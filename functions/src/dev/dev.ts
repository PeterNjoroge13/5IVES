import type { z } from 'zod';
import {
  devApi,
  FAST_TIMING,
  localDate,
  otherMember,
  previousMonth,
  REAL_TIMING,
  scorePair,
  sortPair,
  type CallTiming,
  type FriendshipDoc,
} from '@app/shared';
import { announceCall, sweepCalls, writeNewCall } from '../core/calls';
import type { Ctx } from '../core/ctx';
import { at, isReachable, newId, readPair } from '../core/db';
import { AppError } from '../core/errors';
import { requireUser } from '../core/people';
import { makeRecap, makeRecaps } from '../core/recaps';
import { cancelRing, dispatchDue, planAll } from '../core/rings';
import { letDemoFriendAct, stepDemoFriends } from './demoFriends';
import { pastCalls } from './history';

/** devSettings/timing: emulator only. The last choice also applies to callbacks and "try someone else". */
const settingRef = (ctx: Ctx) => ctx.db.doc('devSettings/timing');
export const localTiming = async (ctx: Ctx): Promise<CallTiming> =>
  (await settingRef(ctx).get()).get('fast') === true ? FAST_TIMING : REAL_TIMING;

const friendsOf = async (ctx: Ctx, uid: string): Promise<FriendshipDoc[]> =>
  (
    await ctx.db
      .collection('friendships')
      .where('members', 'array-contains', uid)
      .where('status', '==', 'accepted')
      .get()
  ).docs.map((d) => d.data() as FriendshipDoc);

/** Rings me and a friend now. Skips the hours and the once-a-day rule, and checks everything else. */
export const devRingMe = async (ctx: Ctx, uid: string, i: z.output<typeof devApi.devRingMe>) => {
  const r = at(ctx.db);
  await requireUser(ctx, uid);
  await settingRef(ctx).set({ fast: i.fast });
  const friends = (await friendsOf(ctx, uid))
    .map((f) => ({
      friend: otherMember(f.members, uid),
      score: scorePair(
        { lastTalkedAt: f.lastTalkedAt, missStreak: 0, prefA: 'normal', prefB: 'normal' },
        ctx.now(),
        ctx.rng,
      ),
    }))
    .sort((a, b) => b.score - a.score)
    .map((f) => f.friend)
    .filter((f) => !i.friendUid || f === i.friendUid);
  for (const friend of friends) {
    const callId = newId();
    const timing = i.fast ? FAST_TIMING : REAL_TIMING;
    const members = sortPair(uid, friend);
    const result = await ctx.db.runTransaction(async (tx) => {
      const now = ctx.now();
      const f = await readPair(ctx, tx, ...members);
      if (f.busy[members.indexOf(uid)]) throw new AppError('busy');
      if (
        f.friendship?.status !== 'accepted' ||
        f.blocked ||
        f.prefs.includes('never') ||
        f.busy.includes(true)
      )
        return null;
      const [a, b] = f.users;
      if (!a || !b || !isReachable(ctx, a) || !isReachable(ctx, b)) return null;
      const dates: [string, string] = [localDate(now, a.timeZone), localDate(now, b.timeZone)];
      const slots = await Promise.all(members.map((m, n) => tx.get(r.slot(m, dates[n] as string))));
      tx.create(r.ring(callId), {
        members,
        localDates: dates,
        scheduledFor: now,
        status: 'rung',
        createdAt: now,
      });
      slots.forEach((s, n) =>
        tx.set(s.ref, {
          uid: members[n] as string,
          localDate: dates[n] as string,
          ringId: callId,
          scheduledFor: now,
          status: 'rung',
          fallbackUsed: false,
        }),
      );
      const replaced = slots
        .filter((s) => s.data()?.status === 'planned')
        .map((s) => s.data()?.ringId as string);
      return {
        state: writeNewCall(ctx, tx, { callId, members, kind: 'daily' }, timing, now),
        replaced,
        demo: (friend === members[0] ? a : b).demo,
      };
    });
    if (!result) continue;
    for (const ringId of new Set(result.replaced)) await cancelRing(ctx, ringId);
    if (result.demo && i.friend !== 'none') await letDemoFriendAct(ctx, callId, friend, i.friend);
    await announceCall(ctx, callId, result.state);
    return { ok: true, callId, friendUid: friend };
  }
  throw new AppError(
    'unreachable',
    'No friend can be rung right now. Both people need a registered device, or a demo friend.',
  );
};

/** Gives me a few months of calls with every friend. Safe to press twice. */
export const devFillHistory = async (ctx: Ctx, uid: string) => {
  const r = at(ctx.db);
  const me = await requireUser(ctx, uid);
  const friendships = await friendsOf(ctx, uid);
  let n = 0;
  for (const f of friendships) {
    const friend = otherMember(f.members, uid);
    const them = await requireUser(ctx, friend);
    const past = pastCalls(
      { uid, timeZone: me.timeZone },
      { uid: friend, timeZone: them.timeZone },
      { days: 100, everyDays: 4 + n * 3, quietDays: 1 + n * 5 },
      ctx.now(),
    );
    n++;
    const batch = ctx.db.batch();
    for (const c of past.calls) batch.set(r.call(c.id), c.doc);
    batch.update(r.friendship(uid, friend), { ...past.friendship });
    await batch.commit();
  }
  return { ok: true, friends: friendships.length };
};

/** Makes last month's recap again, filling in some history first if there is nothing to show. */
export const devShowRecap = async (ctx: Ctx, uid: string) => {
  const me = await requireUser(ctx, uid);
  const month = previousMonth(ctx.now(), me.timeZone);
  await at(ctx.db).recap(uid, month).delete();
  let recap = await makeRecap(ctx, uid, me.timeZone, month);
  if (!recap) {
    await devFillHistory(ctx, uid);
    recap = await makeRecap(ctx, uid, me.timeZone, month);
  }
  if (!recap) throw new AppError('notFound', 'Add a friend first, then try again.');
  return { ok: true, month };
};

/** The scheduled jobs don't run by themselves in the emulator. This runs all of them once. */
export const devTick = async (ctx: Ctx) => {
  await sweepCalls(ctx);
  await stepDemoFriends(ctx);
  await dispatchDue(ctx);
  const planned = await planAll(ctx);
  await makeRecaps(ctx);
  return { ok: true, planned };
};
