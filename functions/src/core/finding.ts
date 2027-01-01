import { randomInt } from 'node:crypto';
import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import {
  LIMITS,
  readPhone,
  usernameFrom,
  type ApiInput,
  type ApiOutput,
  type FoundPerson,
  type FriendshipDoc,
  type PhoneDoc,
  type UserDoc,
  type UsernameDoc,
} from '@app/shared';
import type { Ctx, PhoneService } from './ctx';
import { at, chunks } from './db';
import { AppError } from './errors';
import { newRequest, tellNewFriend } from './friends';
import { checkLimit, DAY, HOUR, useLimit } from './limits';
import { claimUsername, isFree } from './names';
import { sendNote } from './notify';
import { requireUser } from './people';

const OK = { ok: true } as const;

// ---- My username ----

export const checkUsername = async (ctx: Ctx, uid: string, i: ApiInput<'checkUsername'>): Promise<ApiOutput['checkUsername']> => {
  const r = at(ctx.db);
  const free = async (names: string[]) => {
    const docs = await ctx.db.getAll(...names.map((n) => r.username(n)));
    return names.filter((n, k) => isFree(ctx, uid, n, docs[k]?.data() as UsernameDoc | undefined));
  };
  if ((await free([i.username])).length) return { free: true, ideas: [] };
  const base = usernameFrom(i.username) || 'friend';
  const ideas = [...new Set(Array.from({ length: 6 }, () => `${base}${randomInt(10, 1000)}`))];
  return { free: false, ideas: (await free(ideas)).slice(0, 3) };
};

export const setUsername = async (ctx: Ctx, uid: string, i: ApiInput<'setUsername'>) => {
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const me = (await tx.get(r.user(uid))).data();
    if (!me) throw new AppError('notFound', 'Finish setting up first.');
    if (me.username === i.username) return;
    const claim = await claimUsername(ctx, tx, uid, i.username, me.username);
    const count = await checkLimit(ctx, tx, { key: `username_${uid}`, uids: [uid], max: 3, windowMs: DAY });
    claim();
    count();
    tx.update(r.user(uid), { username: i.username });
    tx.set(r.profile(uid), { username: i.username }, { merge: true });
  });
  return OK;
};

export const setFindable = async (ctx: Ctx, uid: string, i: ApiInput<'setFindable'>) => {
  await requireUser(ctx, uid);
  const changes: Partial<UserDoc> = {
    ...(i.username !== undefined && { findByUsername: i.username }),
    ...(i.phone !== undefined && { findByPhone: i.phone }),
  };
  if (Object.keys(changes).length) await at(ctx.db).user(uid).update(changes);
  return OK;
};

// ---- My phone number ----

const phonesOf = (ctx: Ctx): PhoneService => {
  if (!ctx.phones) throw new AppError('notAllowed', "Finding friends from contacts isn't on yet.");
  return ctx.phones;
};
const mustRead = (phone: string) => {
  const read = readPhone(phone);
  if (!read) throw new AppError('invalid', "That doesn't look like a phone number.");
  return read;
};

export const startPhone = async (ctx: Ctx, uid: string, i: ApiInput<'startPhone'>) => {
  const phones = phonesOf(ctx);
  const { number } = mustRead(i.phone);
  await requireUser(ctx, uid);
  // Every text costs money, and nobody should be able to fill a stranger's phone with codes.
  await ctx.db.runTransaction(async (tx) => {
    const count = [
      await checkLimit(ctx, tx, { key: `text_${uid}`, uids: [uid], max: 5, windowMs: DAY }),
      await checkLimit(ctx, tx, { key: `textto_${phones.id(number)}`, uids: [uid], max: 5, windowMs: DAY }),
      await checkLimit(ctx, tx, { key: 'texts', uids: [], max: phones.textsPerDay, windowMs: DAY }),
    ];
    for (const c of count) c();
  });
  if (!(await phones.sendCode(number)))
    throw new AppError('invalid', "We can't send a text to that number. Check it, or try another one.");
  return OK;
};

export const confirmPhone = async (ctx: Ctx, uid: string, i: ApiInput<'confirmPhone'>) => {
  const phones = phonesOf(ctx);
  const { number, country } = mustRead(i.phone);
  await requireUser(ctx, uid);
  await useLimit(ctx, { key: `code_${uid}`, uids: [uid], max: 10, windowMs: HOUR });
  if (!(await phones.checkCode(number, i.code))) throw new AppError('codeWrong');
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const ref = r.phone(phones.id(number));
    const [me, taken, mine] = await Promise.all([
      tx.get(r.user(uid)),
      tx.get(ref),
      tx.get(ctx.db.collection('phones').where('uid', '==', uid)),
    ]);
    if (!me.exists) throw new AppError('notFound');
    // Numbers get new owners. Whoever holds the phone now is right.
    const before = taken.data()?.uid;
    const other = before && before !== uid ? await tx.get(r.user(before)) : null;
    if (other?.exists) tx.update(other.ref, { phone: FieldValue.delete() });
    for (const d of mine.docs) if (d.id !== ref.id) tx.delete(d.ref);
    tx.set(ref, { uid, checkedAt: ctx.now() });
    tx.update(me.ref, { phone: { end: number.slice(-2), country } });
  });
  return OK;
};

export const removePhone = async (ctx: Ctx, uid: string) => {
  await requireUser(ctx, uid);
  const mine = await ctx.db.collection('phones').where('uid', '==', uid).get();
  const batch = ctx.db.batch();
  for (const d of mine.docs) batch.delete(d.ref);
  batch.update(at(ctx.db).user(uid), { phone: FieldValue.delete() });
  await batch.commit();
  return OK;
};

// ---- Finding someone ----

type How = 'username' | 'phone';
const allows = (u: UserDoc, how: How) => (how === 'username' ? u.findByUsername : u.findByPhone) !== false;

/**
 * The people behind these IDs, as far as I may know about them. Someone who is hidden, blocked, closed, or said
 * "Not now" is left out, exactly as if they weren't here.
 */
const visible = async (ctx: Ctx, uid: string, ids: string[], how: How) => {
  const r = at(ctx.db);
  const seen = new Map<string, { person: FoundPerson; friendship: FriendshipDoc | undefined }>();
  for (const group of chunks([...new Set(ids)], 50)) {
    const refs = group.flatMap((id): DocumentReference[] => [
      r.user(id), r.friendship(uid, id), r.block(uid, id), r.block(id, uid), r.decline(id, uid), ctx.db.doc(`suspensions/${id}`),
    ]);
    const docs = await ctx.db.getAll(...refs);
    group.forEach((id, n) => {
      const [user, friendship, ...hidden] = docs.slice(n * 6, n * 6 + 6);
      const u = user?.data() as UserDoc | undefined;
      const f = friendship?.data() as FriendshipDoc | undefined;
      const [, , declined] = hidden;
      const stillDeclined = declined?.exists && ctx.now() - (declined.get('at') as number) < LIMITS.declineMs;
      if (!u?.onboardingComplete || hidden.some((d) => d !== declined && d.exists)) return;
      // If there is already something between us, hiding would only be confusing.
      if (id !== uid && !f && (!allows(u, how) || stillDeclined)) return;
      seen.set(id, {
        person: { displayName: u.displayName, photoURL: u.photoURL, tint: u.tint ?? null, username: u.username ?? null },
        friendship: f,
      });
    });
  }
  return seen;
};

const ownerOf = async (ctx: Ctx, username: string): Promise<string | null> => {
  const owner = (await at(ctx.db).username(username).get()).data();
  return owner && owner.releasedAt === null ? owner.uid : null;
};

export const findPerson = async (ctx: Ctx, uid: string, i: ApiInput<'findPerson'>): Promise<ApiOutput['findPerson']> => {
  await requireUser(ctx, uid);
  await useLimit(ctx, { key: `find_${uid}`, uids: [uid], max: 60, windowMs: HOUR });
  const id = await ownerOf(ctx, i.username);
  const hit = id ? (await visible(ctx, uid, [id], 'username')).get(id) : undefined;
  if (!hit) return { person: null };
  const f = hit.friendship;
  const relation = id === uid ? 'me' : !f ? 'none' : f.status === 'accepted' ? 'friends' : f.requestedBy === uid ? 'iAsked' : 'theyAsked';
  return { person: { ...hit.person, relation } };
};

const MOST_PEOPLE = 100;

/** The numbers are used in this one question. They are never stored, and never written to the log. */
export const matchContacts = async (ctx: Ctx, uid: string, i: ApiInput<'matchContacts'>): Promise<ApiOutput['matchContacts']> => {
  const phones = phonesOf(ctx);
  const me = await requireUser(ctx, uid);
  // Only people who can be found this way themselves may look, and not often enough to try every number there is.
  if (!me.phone) throw new AppError('notAllowed', 'Add your own number first.');
  await useLimit(ctx, { key: `contacts_${uid}`, uids: [uid], max: 5, windowMs: DAY });
  const numbers = [...new Set(i.phones)];
  const owners = new Map<string, string>();
  for (const group of chunks(numbers, 300))
    (await ctx.db.getAll(...group.map((n) => at(ctx.db).phone(phones.id(n))))).forEach((d, n) => {
      const owner = (d.data() as PhoneDoc | undefined)?.uid;
      if (owner && owner !== uid && !owners.has(owner)) owners.set(owner, group[n] as string);
    });
  const found = await visible(ctx, uid, [...owners.keys()], 'phone');
  const people = [...found]
    .filter(([, hit]) => !hit.friendship)
    .slice(0, MOST_PEOPLE)
    .map(([id, hit]) => ({ ...hit.person, phone: owners.get(id) as string }));
  return { people };
};

/** Asks someone I found. The way I found them is checked again, so an ID alone is never enough. */
export const requestFriend = async (ctx: Ctx, uid: string, i: ApiInput<'requestFriend'>): Promise<ApiOutput['requestFriend']> => {
  const me = await requireUser(ctx, uid);
  await useLimit(ctx, { key: `ask_${uid}`, uids: [uid], max: 20, windowMs: DAY });
  const gone = () => new AppError('notFound', "We couldn't find them. They may have changed something.");
  let to: string | null;
  if ('username' in i) to = await ownerOf(ctx, i.username);
  else {
    if (!me.phone) throw new AppError('notAllowed', 'Add your own number first.');
    to = (await at(ctx.db).phone(phonesOf(ctx).id(i.phone)).get()).data()?.uid ?? null;
  }
  if (to === uid) throw new AppError('invalid', "That's you.");
  const hit = to ? (await visible(ctx, uid, [to], 'username' in i ? 'username' : 'phone')).get(to) : undefined;
  if (!to || !hit) throw gone();
  const friendUid = to;
  const r = at(ctx.db);
  const { status, news } = await ctx.db.runTransaction(async (tx) => {
    const [friendship, blockA, blockB, them] = await Promise.all([
      tx.get(r.friendship(uid, friendUid)),
      tx.get(r.block(uid, friendUid)),
      tx.get(r.block(friendUid, uid)),
      tx.get(r.user(friendUid)),
    ]);
    if (blockA.exists || blockB.exists || !them.exists) throw gone();
    const old = friendship.data();
    if (old?.status === 'accepted') throw new AppError('alreadyFriends');
    if (old?.requestedBy === uid) return { status: 'pending' as const, news: false };
    tx.delete(r.decline(uid, friendUid));
    if (old) {
      tx.update(friendship.ref, { status: 'accepted' });
      return { status: 'accepted' as const, news: true };
    }
    tx.set(friendship.ref, newRequest(ctx, uid, friendUid));
    return { status: 'pending' as const, news: true };
  });
  if (news && status === 'accepted') await tellNewFriend(ctx, uid, friendUid);
  if (news && status === 'pending')
    await sendNote(ctx, friendUid, {
      title: `${me.displayName} wants to be friends`,
      body: 'Say yes only if you know them.',
      link: '/friends',
    });
  return { displayName: hit.person.displayName, status };
};
