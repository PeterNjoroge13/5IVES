import type { Transaction } from 'firebase-admin/firestore';
import {
  addDays,
  canRingAt,
  isOver,
  LIMITS,
  localDate,
  otherMember,
  pairId,
  planRings,
  RHYTHM_REACH_DAYS,
  rhythmAllows,
  scorePair,
  sortPair,
  type AudioTicket,
  type DailySlotDoc,
  type FriendPrefDoc,
  type Frequency,
  type FriendshipDoc,
  type Millis,
  type PairStatsDoc,
  type PlannedRing,
  type ScheduledRingDoc,
  type UserDoc,
} from '@app/shared';
import { announceCall, ticketFor, writeNewCall } from './calls';
import type { Ctx } from './ctx';
import { at, eachSafely, isReachable, newId, readPair, ringIdFor, type BlockDoc, type PairFacts } from './db';
import { AppError } from './errors';
import { checkLimit, DAY, HOUR, MINUTE } from './limits';
import { isOutsideThePlan } from './practice';

/** Does everything about this pair allow a ring at this moment? Never says which part didn't. */
const mayRing = (ctx: Ctx, f: PairFacts, now: Millis): boolean =>
  f.friendship?.status === 'accepted' &&
  !f.blocked &&
  !f.prefs.includes('never') &&
  f.users.every((u) => u !== null && canRingAt(u, now) && isReachable(ctx, u)) &&
  !f.busy.includes(true);

const nearbySlots = async (ctx: Ctx, tx: Transaction, uid: string, date: string) => {
  const r = at(ctx.db);
  const [before, day, after] = await Promise.all(
    [-1, 0, 1].map((n) => tx.get(r.slot(uid, addDays(date, n)))),
  );
  return { day: day?.data() ?? null, others: [before?.data(), after?.data()].filter((s) => s !== undefined) };
};
const tooClose = (slots: DailySlotDoc[], t: Millis): boolean =>
  slots.some((s) => Math.abs(s.scheduledFor - t) < LIMITS.minGapBetweenRingsMs);

/** Saves one ring and both slots together. Safe to repeat, and safe when two planners run at once. */
export const saveRing = (ctx: Ctx, p: PlannedRing): Promise<boolean> =>
  ctx.db.runTransaction(async (tx) => {
    const r = at(ctx.db);
    const members = sortPair(...p.members);
    const localDates: [string, string] =
      members[0] === p.members[0] ? p.localDates : [p.localDates[1], p.localDates[0]];
    const ringId = ringIdFor(members, localDates);
    const [ring, friendship, a, b] = await Promise.all([
      tx.get(r.ring(ringId)),
      tx.get(r.friendship(...members)),
      nearbySlots(ctx, tx, members[0], localDates[0]),
      nearbySlots(ctx, tx, members[1], localDates[1]),
    ]);
    if (ring.exists && ring.data()?.status !== 'cancelled') return false;
    if (friendship.data()?.status !== 'accepted' || a.day || b.day) return false;
    if (tooClose([...a.others, ...b.others], p.scheduledFor)) return false;
    tx.set(ring.ref, {
      members,
      localDates,
      scheduledFor: p.scheduledFor,
      status: 'planned',
      createdAt: ctx.now(),
    });
    members.forEach((uid, i) => {
      const date = localDates[i] as string;
      tx.set(r.slot(uid, date), {
        uid,
        localDate: date,
        ringId,
        scheduledFor: p.scheduledFor,
        status: 'planned',
        fallbackUsed: false,
      });
    });
    return true;
  });

/** Reads first, then hands back the writes: the ring is called off and both days are free again. */
const prepareCancel = async (ctx: Ctx, tx: Transaction, ringId: string): Promise<() => void> => {
  const r = at(ctx.db);
  const ring = await tx.get(r.ring(ringId));
  const data = ring.data();
  if (data?.status !== 'planned') return () => {};
  const slots = await Promise.all(
    data.members.map((uid, i) => tx.get(r.slot(uid, data.localDates[i] as string))),
  );
  return () => {
    tx.update(ring.ref, { status: 'cancelled' });
    for (const s of slots)
      if (s.data()?.ringId === ringId && s.data()?.status === 'planned') tx.delete(s.ref);
  };
};

export const cancelRing = (ctx: Ctx, ringId: string): Promise<void> =>
  ctx.db.runTransaction(async (tx) => (await prepareCancel(ctx, tx, ringId))());

/** Calls off planned rings for one person, or for one pair. */
export const cancelPlanned = async (ctx: Ctx, uid: string, friendUid?: string): Promise<void> => {
  const mine = await ctx.db
    .collection('scheduledRings')
    .where('members', 'array-contains', uid)
    .where('status', '==', 'planned')
    .get();
  for (const d of mine.docs)
    if (!friendUid || (d.data() as ScheduledRingDoc).members.includes(friendUid)) await cancelRing(ctx, d.id);
};

/** Plans the next 24 hours. First lets go of plans that no longer suit someone, so their friend is free. */
export const planAll = async (ctx: Ctx): Promise<number> => {
  const { db } = ctx;
  const now = ctx.now();
  const [users, planned, slots] = await Promise.all([
    db.collection('users').where('onboardingComplete', '==', true).get(),
    db.collection('scheduledRings').where('status', '==', 'planned').get(),
    db
      .collection('dailySlots')
      .where('scheduledFor', '>', now - (RHYTHM_REACH_DAYS + 1) * DAY)
      .get(),
  ]);
  const datesOf = new Map<string, string[]>();
  for (const d of slots.docs) {
    const s = d.data() as DailySlotDoc;
    datesOf.set(s.uid, [...(datesOf.get(s.uid) ?? []), s.localDate]);
  }
  const people = new Map(users.docs.map((d) => [d.id, d.data() as UserDoc]));
  const outdated = planned.docs.filter((d) => {
    const ring = d.data() as ScheduledRingDoc;
    if (ring.scheduledFor < now - LIMITS.maxLateMs) return true;
    return ring.members.some((uid, i) => {
      const u = people.get(uid);
      return (
        !u ||
        !isReachable(ctx, u) ||
        !canRingAt(u, ring.scheduledFor) ||
        localDate(ring.scheduledFor, u.timeZone) !== ring.localDates[i] ||
        !rhythmAllows(u.rhythm, uid, ring.localDates[i] as string, datesOf.get(uid) ?? [])
      );
    });
  });
  await eachSafely('Calling off a ring', outdated, (d) => cancelRing(ctx, d.id));

  const calledOff = new Set(outdated.map((d) => d.id));
  const [friendships, prefs, stats, blocks] = await Promise.all([
    db.collection('friendships').where('status', '==', 'accepted').get(),
    db.collectionGroup('friends').get(),
    db.collection('pairStats').get(),
    db.collection('blocks').get(),
  ]);
  const blocked = new Set(
    blocks.docs.map((d) => d.data() as BlockDoc).map((b) => pairId(b.blocker, b.blocked)),
  );
  const missStreaks = new Map(stats.docs.map((d) => [d.id, (d.data() as PairStatsDoc).missStreak]));
  const prefMap: Record<string, Record<string, Frequency>> = {};
  for (const d of prefs.docs) {
    const owner = d.ref.parent.parent?.id;
    if (owner) (prefMap[owner] ??= {})[d.id] = (d.data() as FriendPrefDoc).frequency ?? 'normal';
  }
  const history: Parameters<typeof planRings>[0]['history'] = {};
  for (const d of friendships.docs)
    history[d.id] = {
      lastTalkedAt: (d.data() as FriendshipDoc).lastTalkedAt,
      missStreak: missStreaks.get(d.id) ?? 0,
    };

  const plan = planRings({
    users: [...people].filter(([uid]) => !isOutsideThePlan(uid)).map(([uid, u]) => ({ ...u, uid, reachable: isReachable(ctx, u) })),
    friendships: friendships.docs.map((d) => ({
      members: (d.data() as FriendshipDoc).members,
      accepted: true,
      blocked: blocked.has(d.id),
    })),
    prefs: prefMap,
    history,
    existingSlots: slots.docs
      .map((d) => d.data() as DailySlotDoc)
      .filter((s) => s.status !== 'planned' || !calledOff.has(s.ringId)),
    now,
    rng: ctx.rng,
  });
  let saved = 0;
  await eachSafely('Saving a ring', plan, async (p) => {
    if (await saveRing(ctx, p)) saved++;
  });
  return saved;
};

/** Checks everything again at the last moment, then rings both people or quietly lets it go. */
export const dispatchRing = async (ctx: Ctx, ringId: string): Promise<boolean> => {
  const timing = await ctx.timing();
  const state = await ctx.db.runTransaction(async (tx) => {
    const r = at(ctx.db);
    const ringSnap = await tx.get(r.ring(ringId));
    const ring = ringSnap.data();
    const now = ctx.now();
    if (ring?.status !== 'planned' || ring.scheduledFor > now) return null;
    const facts = await readPair(ctx, tx, ...ring.members);
    const slots = await Promise.all(
      ring.members.map((uid, i) => tx.get(r.slot(uid, ring.localDates[i] as string))),
    );
    const ok =
      now - ring.scheduledFor <= LIMITS.maxLateMs &&
      mayRing(ctx, facts, now) &&
      slots.every((s) => s.data()?.ringId === ringId) &&
      // Someone who travelled may be on another date now, with its own slot.
      facts.users.every((u, i) => u !== null && localDate(now, u.timeZone) === ring.localDates[i]);
    if (!ok) {
      tx.update(ringSnap.ref, { status: 'cancelled' });
      for (const s of slots) if (s.data()?.ringId === ringId) tx.delete(s.ref);
      return null;
    }
    tx.update(ringSnap.ref, { status: 'rung' });
    for (const s of slots) tx.update(s.ref, { status: 'rung' });
    return writeNewCall(ctx, tx, { callId: ringId, members: ring.members, kind: 'daily' }, timing, now);
  });
  if (state) await announceCall(ctx, ringId, state);
  return state !== null;
};

export const dispatchDue = async (ctx: Ctx): Promise<void> => {
  const due = await ctx.db
    .collection('scheduledRings')
    .where('status', '==', 'planned')
    .where('scheduledFor', '<=', ctx.now())
    .get();
  await eachSafely('Ringing', due.docs, (d) => dispatchRing(ctx, d.id));
};

/** "Try someone else": one other friend who is free right now. Once per person per local day. */
export const tryFallback = async (
  ctx: Ctx,
  uid: string,
  i: { callId: string; deviceId: string },
): Promise<AudioTicket> => {
  const { db } = ctx;
  const r = at(db);
  const now = ctx.now();
  const [callSnap, partSnap, meSnap, mySlots] = await Promise.all([
    r.call(i.callId).get(),
    r.part(i.callId, uid).get(),
    r.user(uid).get(),
    db.collection('dailySlots').where('uid', '==', uid).where('ringId', '==', i.callId).get(),
  ]);
  const call = callSnap.data();
  const me = meSnap.data();
  if (!call?.members.includes(uid) || !me) throw new AppError('notFound');
  const slotRef = mySlots.docs[0]?.ref;
  const recent =
    slotRef &&
    (mySlots.docs[0]?.get('localDate') === localDate(now, me.timeZone) || now - call.ringingAt < HOUR);
  if (
    call.kind !== 'daily' ||
    !isOver(call) ||
    call.outcome !== 'didntLineUp' ||
    partSnap.data()?.answeredAt == null ||
    !recent
  )
    throw new AppError('tooLate');
  if (mySlots.docs[0]?.get('fallbackUsed')) throw new AppError('fallbackUsed');

  const friendships = (
    await db
      .collection('friendships')
      .where('members', 'array-contains', uid)
      .where('status', '==', 'accepted')
      .get()
  ).docs.map((d) => d.data() as FriendshipDoc);
  const ranked = await Promise.all(
    friendships
      .map((f) => ({ f, friend: otherMember(f.members, uid) }))
      .filter(({ friend }) => friend !== otherMember(call.members, uid))
      .map(async ({ f, friend }) => {
        const [stats, mine, theirs] = await Promise.all([
          r.pairStats(uid, friend).get(),
          r.pref(uid, friend).get(),
          r.pref(friend, uid).get(),
        ]);
        const score = scorePair(
          {
            lastTalkedAt: f.lastTalkedAt,
            missStreak: stats.data()?.missStreak ?? 0,
            prefA: mine.data()?.frequency ?? 'normal',
            prefB: theirs.data()?.frequency ?? 'normal',
          },
          now,
          ctx.rng,
        );
        return { friend, score };
      }),
  );
  ranked.sort((a, b) => b.score - a.score);

  const timing = await ctx.timing();
  for (const { friend } of ranked) {
    const callId = newId();
    const state = await db.runTransaction(async (tx) => {
      const t = ctx.now();
      const facts = await readPair(ctx, tx, uid, friend);
      const mySlot = await tx.get(slotRef);
      if (mySlot.get('fallbackUsed')) throw new AppError('fallbackUsed');
      if (facts.busy[0]) throw new AppError('busy');
      const them = facts.users[1];
      // Only their hours matter. The person asking is plainly awake.
      if (facts.friendship?.status !== 'accepted' || facts.blocked || facts.prefs.includes('never'))
        return null;
      if (!them || facts.busy[1] || !isReachable(ctx, them) || !canRingAt(them, t)) return null;
      const date = localDate(t, them.timeZone);
      const near = await nearbySlots(ctx, tx, friend, date);
      if (near.day?.status === 'rung' || tooClose(near.others, t)) return null;
      if (them.rhythm && them.rhythm !== 'daily') {
        // They asked for fewer calls. That counts here too.
        const theirs = await tx.get(db.collection('dailySlots').where('uid', '==', friend));
        const dates = theirs.docs.map((d) => (d.data() as DailySlotDoc).localDate);
        if (!rhythmAllows(them.rhythm, friend, date, dates)) return null;
      }
      // Their own planned ring gives way, and the third person goes back to the planner.
      const cancelPlan = near.day ? await prepareCancel(ctx, tx, near.day.ringId) : null;

      cancelPlan?.();
      tx.set(r.slot(friend, date), {
        uid: friend,
        localDate: date,
        ringId: callId,
        scheduledFor: t,
        status: 'rung',
        fallbackUsed: false,
      });
      tx.update(mySlot.ref, { fallbackUsed: true });
      const members = sortPair(uid, friend);
      return writeNewCall(
        ctx,
        tx,
        { callId, members, kind: 'fallback', startedBy: { uid, deviceId: i.deviceId } },
        timing,
        t,
      );
    });
    if (state) {
      await announceCall(ctx, callId, state);
      return ticketFor(ctx, callId, state.call.roomName, uid);
    }
  }
  throw new AppError('nobodyFree');
};

/** A call one person starts. Every refusal about the friend sounds exactly the same. */
export const startCallback = async (
  ctx: Ctx,
  uid: string,
  i: { friendUid: string; deviceId: string },
): Promise<AudioTicket> => {
  const friend = i.friendUid;
  if (friend === uid) throw new AppError('unreachable');
  const callId = newId();
  const timing = await ctx.timing();
  const state = await ctx.db.runTransaction(async (tx) => {
    const now = ctx.now();
    const countMine = await checkLimit(ctx, tx, {
      key: `callback_${uid}`,
      uids: [uid],
      max: 5,
      windowMs: DAY,
    });
    const countPair = await checkLimit(ctx, tx, {
      key: `callback_${pairId(uid, friend)}`,
      uids: [uid, friend],
      max: 1,
      windowMs: 10 * MINUTE,
    });
    const f = await readPair(ctx, tx, uid, friend);
    if (f.busy[0]) throw new AppError('busy');
    const them = f.users[1];
    const free =
      f.friendship?.status === 'accepted' &&
      !f.blocked &&
      f.prefs[1] !== 'never' &&
      them !== null &&
      isReachable(ctx, them) &&
      canRingAt(them, now) &&
      !f.busy[1];
    if (!free) throw new AppError('unreachable');
    countMine();
    countPair();
    const members = sortPair(uid, friend);
    return writeNewCall(
      ctx,
      tx,
      { callId, members, kind: 'callback', startedBy: { uid, deviceId: i.deviceId } },
      timing,
      now,
    );
  });
  await announceCall(ctx, callId, state);
  return ticketFor(ctx, callId, state.call.roomName, uid);
};
