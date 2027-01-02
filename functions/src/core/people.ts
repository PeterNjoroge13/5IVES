import { DateTime } from 'luxon';
import {
  LIMITS,
  localDate,
  otherMember,
  sharedMinutesNextWeek,
  type ApiInput,
  type FriendshipDoc,
  type PublicProfile,
  type UserDoc,
} from '@app/shared';
import type { Ctx } from './ctx';
import { at } from './db';
import { AppError } from './errors';
import { claimUsername } from './names';
import { removeDevices } from './notify';
import { isReviewer } from './practice';
import { planReviewRing } from './review';

const OK = { ok: true } as const;

export const requireUser = async (ctx: Ctx, uid: string): Promise<UserDoc> => {
  const user = (await at(ctx.db).user(uid).get()).data();
  if (!user) throw new AppError('notFound', 'Finish setting up first.');
  return user;
};

/** The part of a person that friends can see. */
const profileOf = (u: UserDoc): PublicProfile => ({
  displayName: u.displayName,
  photoURL: u.photoURL,
  tint: u.tint ?? null,
  ...(u.username && { username: u.username }),
});

export const completeOnboarding = async (ctx: Ctx, uid: string, i: ApiInput<'completeOnboarding'>) => {
  // A sign-in token outlives a deleted account by up to an hour. It must not bring the account back.
  await ctx.auth.getUser(uid).catch((e: { code?: string }) => {
    throw e.code === 'auth/user-not-found' ? new AppError('signedOut') : e;
  });
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const old = (await tx.get(r.user(uid))).data();
    const { username: wanted, ...rest } = i;
    // Changing it later has its own limit, in setUsername.
    const username = old?.username ?? wanted;
    const claim = username && username !== old?.username ? await claimUsername(ctx, tx, uid, username, old?.username) : null;
    const user: UserDoc = {
      createdAt: ctx.now(),
      ringsPaused: false,
      pausedUntil: null,
      skipDate: null,
      hasDevice: false,
      notificationsEnabled: true,
      plan: 'free',
      ...old,
      ...rest,
      ...(username && { username }),
      onboardingComplete: true,
    };
    tx.set(r.user(uid), user);
    tx.set(r.profile(uid), profileOf(user));
    claim?.();
  });
  return OK;
};

export const updateProfile = async (ctx: Ctx, uid: string, i: ApiInput<'updateProfile'>) => {
  const r = at(ctx.db);
  const changes = Object.fromEntries(
    Object.entries(i).filter(([, v]) => v !== undefined),
  ) as Partial<UserDoc>;
  await ctx.db.runTransaction(async (tx) => {
    const old = (await tx.get(r.user(uid))).data();
    if (!old) throw new AppError('notFound', 'Finish setting up first.');
    if (!Object.keys(changes).length) return;
    tx.update(r.user(uid), changes);
    const next = { ...old, ...changes };
    if (next.displayName !== old.displayName || next.photoURL !== old.photoURL || next.tint !== old.tint)
      tx.set(r.profile(uid), profileOf(next));
  });
  return OK;
};

/**
 * These never touch a planned ring, and always answer the same way, so nothing hints that one exists.
 * The planner lets go of plans that no longer fit, and every ring is checked again before it goes out.
 */
const updateMe = async (ctx: Ctx, uid: string, changes: (u: UserDoc) => Partial<UserDoc>) => {
  await at(ctx.db)
    .user(uid)
    .update(changes(await requireUser(ctx, uid)));
  return OK;
};

export const updateAvailability = (ctx: Ctx, uid: string, i: ApiInput<'updateAvailability'>) =>
  updateMe(ctx, uid, () => ({ availability: i.availability }));

export const setRhythm = (ctx: Ctx, uid: string, i: ApiInput<'setRhythm'>) =>
  updateMe(ctx, uid, () => ({ rhythm: i.rhythm }));

export const setInFeed = (ctx: Ctx, uid: string, i: ApiInput<'setInFeed'>) =>
  updateMe(ctx, uid, () => ({ inFeed: i.on }));

export const setPaused = (ctx: Ctx, uid: string, i: ApiInput<'setPaused'>) =>
  updateMe(ctx, uid, (u) => {
    if (i.pause === 'off') return { ringsPaused: false, pausedUntil: null };
    if (i.pause === 'indefinite') return { ringsPaused: true, pausedUntil: null };
    // Calendar days, so the clocks changing doesn't shift the time of day.
    const until = DateTime.fromMillis(ctx.now(), { zone: u.timeZone }).plus({
      days: i.pause === 'day' ? 1 : 7,
    });
    return { ringsPaused: true, pausedUntil: until.toMillis() };
  });

export const skipToday = (ctx: Ctx, uid: string, i: ApiInput<'skipToday'>) =>
  updateMe(ctx, uid, (u) => ({ skipDate: i.skip ? localDate(ctx.now(), u.timeZone) : null }));

const MAX_DEVICES = 10;

export const registerDevice = async (ctx: Ctx, uid: string, i: ApiInput<'registerDevice'>) => {
  if (i.pushKind === 'local' && !ctx.isLocal) throw new AppError('invalid');
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const [user, mine, sameToken] = await Promise.all([
      tx.get(r.user(uid)),
      tx.get(ctx.db.collection(`users/${uid}/devices`)),
      tx.get(ctx.db.collectionGroup('devices').where('pushToken', '==', i.pushToken)),
    ]);
    if (!user.exists) throw new AppError('notFound', 'Finish setting up first.');
    // The same phone, now signed in as someone else. The previous person must stop getting its calls.
    const stale = sameToken.docs.filter((d) => d.ref.path !== r.device(uid, i.deviceId).path);
    const elsewhere = [...new Set(stale.map((d) => d.ref.parent.parent?.id))].filter(
      (o) => o !== undefined && o !== uid,
    );
    const others = await Promise.all(
      elsewhere.map(async (o) => ({
        user: await tx.get(r.user(o as string)),
        devices: await tx.get(ctx.db.collection(`users/${o}/devices`)),
      })),
    );
    for (const d of stale) tx.delete(d.ref);
    for (const o of others)
      if (o.user.exists)
        tx.update(o.user.ref, {
          hasDevice: o.devices.docs.some((d) => !stale.some((s) => s.ref.path === d.ref.path)),
        });

    const keep = mine.docs.filter(
      (d) => d.id !== i.deviceId && !stale.some((s) => s.ref.path === d.ref.path),
    );
    keep.sort((a, b) => a.get('updatedAt') - b.get('updatedAt'));
    for (const d of keep.slice(0, Math.max(0, keep.length - MAX_DEVICES + 1))) tx.delete(d.ref);
    const { deviceId, ...device } = i;
    tx.set(r.device(uid, deviceId), { ...device, updatedAt: ctx.now() });
    tx.update(user.ref, { hasDevice: true });
  });
  if (isReviewer(uid)) await planReviewRing(ctx, uid);
  return OK;
};

export const unregisterDevice = async (ctx: Ctx, uid: string, i: ApiInput<'unregisterDevice'>) => {
  await removeDevices(ctx, uid, [i.deviceId]);
  return OK;
};

/** Which friends share no hours with me. Says nothing about pauses or preferences. */
export const getSharedHours = async (ctx: Ctx, uid: string) => {
  const me = await requireUser(ctx, uid);
  const friendships = await ctx.db
    .collection('friendships')
    .where('members', 'array-contains', uid)
    .where('status', '==', 'accepted')
    .get();
  const uids = friendships.docs.map((d) => otherMember((d.data() as FriendshipDoc).members, uid));
  if (!uids.length) return { noOverlap: [] };
  const users = await ctx.db.getAll(...uids.map((f) => at(ctx.db).user(f)));
  const now = ctx.now();
  const noOverlap = uids.filter((_, i) => {
    const friend = users[i]?.data() as UserDoc | undefined;
    return !friend || sharedMinutesNextWeek(me, friend, now) * 60_000 < LIMITS.minOverlapMs;
  });
  return { noOverlap };
};
