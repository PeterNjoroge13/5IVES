import { randomInt } from 'node:crypto';
import {
  LIMITS,
  sortPair,
  type ApiInput,
  type ApiOutput,
  type FriendshipDoc,
  type InviteDoc,
  type PublicProfile,
} from '@app/shared';
import { leaveCallWith } from './calls';
import type { Ctx } from './ctx';
import { at, type BlockDoc } from './db';
import { AppError } from './errors';
import { DAY, HOUR, useLimit } from './limits';
import { sendNote } from './notify';
import { requireUser } from './people';
import { cancelPlanned } from './rings';

const OK = { ok: true } as const;

// No look-alike characters, since people do read these out loud. 20 characters is about 116 bits.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const newCode = (): string => Array.from({ length: 20 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export const createInvite = async (ctx: Ctx, uid: string): Promise<ApiOutput['createInvite']> => {
  await requireUser(ctx, uid);
  await useLimit(ctx, { key: `invite_${uid}`, uids: [uid], max: 30, windowMs: DAY });
  const code = newCode();
  const now = ctx.now();
  const expiresAt = now + LIMITS.inviteTtlMs;
  await at(ctx.db)
    .invite(code)
    .create({ createdBy: uid, createdAt: now, expiresAt, useCount: 0, maxUses: LIMITS.inviteMaxUses });
  return { code, url: `${ctx.webOrigin}/i/${code}`, expiresAt };
};

export const newRequest = (ctx: Ctx, from: string, to: string): FriendshipDoc => ({
  members: sortPair(from, to),
  status: 'pending',
  requestedBy: from,
  createdAt: ctx.now(),
  lastTalkedAt: null,
  totalCalls: 0,
  totalSeconds: 0,
  weekStreak: 0,
  lastStreakWeek: null,
});

const usable = (invite: InviteDoc, now: number): boolean =>
  now < invite.expiresAt && invite.useCount < invite.maxUses;

export const previewInvite = async (
  ctx: Ctx,
  uid: string | null,
  i: ApiInput<'previewInvite'>,
): Promise<ApiOutput['previewInvite']> => {
  const r = at(ctx.db);
  const nothing = { valid: false, displayName: null, photoURL: null };
  const invite = (await r.invite(i.code).get()).data();
  if (!invite || !usable(invite, ctx.now())) return nothing;
  const from = invite.createdBy;
  if (uid && uid !== from) {
    const blocks = await ctx.db.getAll(r.block(uid, from), r.block(from, uid));
    if (blocks.some((b) => b.exists)) return nothing;
  }
  const profile = (await r.profile(from).get()).data();
  return profile ? { valid: true, displayName: profile.displayName, photoURL: profile.photoURL } : nothing;
};

export const redeemInvite = async (
  ctx: Ctx,
  uid: string,
  i: ApiInput<'redeemInvite'>,
): Promise<ApiOutput['redeemInvite']> => {
  await requireUser(ctx, uid);
  await useLimit(ctx, { key: `redeem_${uid}`, uids: [uid], max: 30, windowMs: HOUR });
  const r = at(ctx.db);
  const { result, news, me } = await ctx.db.runTransaction(async (tx) => {
    const inviteSnap = await tx.get(r.invite(i.code));
    const invite = inviteSnap.data();
    if (!invite) throw new AppError('inviteInvalid');
    const from = invite.createdBy;
    if (from === uid) throw new AppError('inviteOwn');
    const [mine, theirs, blockA, blockB, friendshipSnap, theyDeclined, iDeclined] = await Promise.all([
      tx.get(r.profile(uid)),
      tx.get(r.profile(from)),
      tx.get(r.block(uid, from)),
      tx.get(r.block(from, uid)),
      tx.get(r.friendship(uid, from)),
      tx.get(r.decline(from, uid)),
      tx.get(r.decline(uid, from)),
    ]);
    const profile = theirs.data();
    // A block looks exactly like a link that stopped working.
    if (!profile || blockA.exists || blockB.exists) throw new AppError('inviteInvalid');
    const old = friendshipSnap.data();
    if (old?.status === 'accepted') throw new AppError('alreadyFriends');
    const answer = (status: 'pending' | 'accepted', isNews: boolean) => ({
      result: { friendUid: from, displayName: profile.displayName, status },
      news: isNews,
      me: mine.data()?.displayName ?? 'A friend',
    });
    // Tapping the link twice changes nothing and doesn't use the invite up.
    if (old?.requestedBy === uid) return answer('pending', false);
    if (!usable(invite, ctx.now())) throw new AppError('inviteInvalid');
    // After a "Not now" the same link must not ask again. A link they made since then is a new welcome.
    const declined = theyDeclined.data();
    if (!old && declined && invite.createdAt <= declined.at) throw new AppError('inviteInvalid');
    tx.delete(theyDeclined.ref);
    tx.delete(iDeclined.ref);
    tx.update(inviteSnap.ref, { useCount: invite.useCount + 1 });
    if (old) {
      // They asked first, and now I'm asking them. That's a yes from both.
      tx.update(friendshipSnap.ref, { status: 'accepted' });
      return answer('accepted', true);
    }
    tx.set(friendshipSnap.ref, newRequest(ctx, uid, from));
    return answer('pending', true);
  });
  if (news)
    await sendNote(
      ctx,
      result.friendUid,
      result.status === 'accepted'
        ? {
            title: `You and ${me} are friends now`,
            body: 'You might hear from each other soon.',
            link: `/friend/${uid}`,
          }
        : {
            title: `${me} used your invite`,
            body: 'Say yes to start getting calls together.',
            link: '/friends',
          },
    );
  return result;
};

export const tellNewFriend = async (ctx: Ctx, uid: string, friendUid: string): Promise<void> => {
  const me = (await at(ctx.db).profile(uid).get()).data()?.displayName ?? 'A friend';
  await sendNote(ctx, friendUid, {
    title: `You and ${me} are friends now`,
    body: 'You might hear from each other soon.',
    link: `/friend/${uid}`,
  });
};

export const respondToFriendRequest = async (
  ctx: Ctx,
  uid: string,
  i: ApiInput<'respondToFriendRequest'>,
) => {
  const r = at(ctx.db);
  const accepted = await ctx.db.runTransaction(async (tx) => {
    const snap = await tx.get(r.friendship(uid, i.friendUid));
    const f = snap.data();
    if (f?.status === 'accepted' && i.accept) return false;
    // You can't say yes to your own request.
    if (f?.status !== 'pending' || f.requestedBy === uid)
      throw new AppError('notFound', 'That request is no longer here.');
    if (i.accept) tx.update(snap.ref, { status: 'accepted' });
    else {
      tx.delete(snap.ref);
      // Now that anyone can ask by username, "Not now" has to last a while.
      tx.set(r.decline(uid, i.friendUid), { uids: [uid, i.friendUid], at: ctx.now() });
    }
    return i.accept;
  });
  if (accepted) await tellNewFriend(ctx, uid, i.friendUid);
  return OK;
};

/** Removes every trace of the friendship, on both sides. Also withdraws a pending request. */
export const partWays = async (ctx: Ctx, uid: string, friendUid: string): Promise<void> => {
  const r = at(ctx.db);
  const batch = ctx.db.batch();
  batch.delete(r.friendship(uid, friendUid));
  batch.delete(r.pairStats(uid, friendUid));
  batch.delete(r.pref(uid, friendUid));
  batch.delete(r.pref(friendUid, uid));
  await batch.commit();
  await cancelPlanned(ctx, uid, friendUid);
  await leaveCallWith(ctx, uid, friendUid);
};

export const removeFriend = async (ctx: Ctx, uid: string, i: ApiInput<'removeFriend'>) => {
  await partWays(ctx, uid, i.friendUid);
  return OK;
};

export const setFriendFrequency = async (ctx: Ctx, uid: string, i: ApiInput<'setFriendFrequency'>) => {
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const f = (await tx.get(r.friendship(uid, i.friendUid))).data();
    if (f?.status !== 'accepted') throw new AppError('notFound');
    tx.set(r.pref(uid, i.friendUid), { frequency: i.frequency }, { merge: true });
  });
  return OK;
};

/** A reminder to myself. The friend can't see it, or tell that there is one. */
export const setFriendNote = async (ctx: Ctx, uid: string, i: ApiInput<'setFriendNote'>) => {
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const f = (await tx.get(r.friendship(uid, i.friendUid))).data();
    if (f?.status !== 'accepted') throw new AppError('notFound');
    tx.set(r.pref(uid, i.friendUid), { note: i.note.trim() }, { merge: true });
  });
  return OK;
};

export const blockUser = async (ctx: Ctx, uid: string, i: ApiInput<'blockUser'>) => {
  if (i.friendUid === uid) throw new AppError('invalid');
  const r = at(ctx.db);
  // Block first, so nothing new can start between the two steps.
  if ((await r.profile(i.friendUid).get()).exists)
    await r.block(uid, i.friendUid).set({ blocker: uid, blocked: i.friendUid, createdAt: ctx.now() });
  await partWays(ctx, uid, i.friendUid);
  return OK;
};

export const unblockUser = async (ctx: Ctx, uid: string, i: ApiInput<'unblockUser'>) => {
  await at(ctx.db).block(uid, i.friendUid).delete();
  return OK;
};

export const listBlocked = async (ctx: Ctx, uid: string): Promise<ApiOutput['listBlocked']> => {
  const blocks = (await ctx.db.collection('blocks').where('blocker', '==', uid).get()).docs.map(
    (d) => d.data() as BlockDoc,
  );
  if (!blocks.length) return { people: [] };
  const profiles = await ctx.db.getAll(...blocks.map((b) => at(ctx.db).profile(b.blocked)));
  return {
    people: blocks.map((b, n) => ({
      uid: b.blocked,
      displayName: (profiles[n]?.data() as PublicProfile | undefined)?.displayName ?? 'Someone',
    })),
  };
};

/** reports/{id}: server only. */
export interface ReportDoc {
  reporter: string;
  about: string;
  reason: ApiInput<'reportUser'>['reason'];
  details: string;
  createdAt: number;
  /** What the reporter saw, in case the person changes it. Removed if the person deletes their account. */
  seen?: Pick<PublicProfile, 'displayName' | 'photoURL' | 'username'> | null;
  /** Set from scripts/admin.mjs once someone has looked. */
  handledAt?: number;
  outcome?: string;
}

export const reportUser = async (ctx: Ctx, uid: string, i: ApiInput<'reportUser'>) => {
  if (i.friendUid === uid) throw new AppError('invalid');
  await useLimit(ctx, { key: `report_${uid}`, uids: [uid], max: 10, windowMs: DAY });
  const profile = (await at(ctx.db).profile(i.friendUid).get()).data();
  if (profile) {
    const report: ReportDoc = {
      reporter: uid,
      about: i.friendUid,
      reason: i.reason,
      details: i.details,
      createdAt: ctx.now(),
      seen: { displayName: profile.displayName, photoURL: profile.photoURL, ...(profile.username && { username: profile.username }) },
    };
    const { id } = await ctx.db.collection('reports').add(report);
    // Set up an alert on these words (docs/RUNNING.md), so that a report reaches a person.
    console.warn('NEW REPORT', { id, reason: i.reason });
  }
  return OK;
};
