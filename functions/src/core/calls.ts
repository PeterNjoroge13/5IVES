import { randomUUID } from 'node:crypto';
import type { Transaction } from 'firebase-admin/firestore';
import {
  advanceStreak,
  brand,
  checkAnswer,
  emptyPrivate,
  isOver,
  newCall,
  nextDeadline,
  otherMember,
  REAL_TIMING,
  reduceCall,
  type AudioTicket,
  type CallDoc,
  type CallEffect,
  type CallEvent,
  type CallKind,
  type CallState,
  type CallTiming,
  type FriendshipDoc,
  type Millis,
} from '@app/shared';
import type { Ctx } from './ctx';
import { at, eachSafely } from './db';
import { AppError } from './errors';
import { DAY } from './limits';
import { pushTo, sendNote } from './notify';
import { isPractice } from './practice';

/** callTimings/{callId}: emulator only, so a fast call stays fast for every later timer. */
const timingRef = (ctx: Ctx, callId: string) => ctx.db.doc(`callTimings/${callId}`);

export const timingOf = async (ctx: Ctx, callId: string): Promise<CallTiming> => {
  if (!ctx.isLocal) return REAL_TIMING;
  return ((await timingRef(ctx, callId).get()).data() as CallTiming | undefined) ?? REAL_TIMING;
};

export const loadCall = async (ctx: Ctx, tx: Transaction, callId: string): Promise<CallState | null> => {
  const r = at(ctx.db);
  const call = (await tx.get(r.call(callId))).data();
  if (!call) return null;
  const state: CallState = { call, parts: {}, mine: {} };
  await Promise.all(
    call.members.map(async (uid) => {
      const [part, mine] = await Promise.all([tx.get(r.part(callId, uid)), tx.get(r.myCall(uid))]);
      state.parts[uid] = part.data() ?? emptyPrivate();
      const m = mine.data();
      // Someone's state may already belong to a newer call. Then it's none of this call's business.
      state.mine[uid] = m?.callId === callId ? { phase: m.phase, deviceId: m.deviceId } : null;
    }),
  );
  return state;
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Only documents that changed are written, so one person's choice never reaches a document the other can read. */
const saveCall = (
  ctx: Ctx,
  tx: Transaction,
  callId: string,
  prev: CallState,
  next: CallState,
  now: Millis,
): void => {
  const r = at(ctx.db);
  if (!same(prev.call, next.call)) tx.set(r.call(callId), next.call);
  for (const uid of prev.call.members) {
    const part = next.parts[uid];
    if (part && !same(prev.parts[uid], part)) tx.set(r.part(callId, uid), part);
    const before = prev.mine[uid] ?? null;
    const after = next.mine[uid] ?? null;
    if (before === null || same(before, after)) continue;
    if (after === null) tx.delete(r.myCall(uid));
    else tx.set(r.myCall(uid), { callId, ...after, updatedAt: now });
  }
};

/** Reads what the ending needs, and returns the writes for the friendship and the hidden stats. */
const settle = async (ctx: Ctx, tx: Transaction, call: CallDoc, connected: boolean, now: Millis) => {
  const r = at(ctx.db);
  const [a, b] = call.members;
  const [friendshipSnap, statsSnap, userA, userB] = await Promise.all([
    tx.get(r.friendship(a, b)),
    tx.get(r.pairStats(a, b)),
    tx.get(r.user(a)),
    tx.get(r.user(b)),
  ]);
  const friendship = friendshipSnap.data();
  if (friendship?.status !== 'accepted') return () => {};
  const endedAt = call.endedAt ?? now;
  let update: Partial<FriendshipDoc> | null = null;
  if (call.counted) {
    const zones: [string, string] = [userA.data()?.timeZone ?? 'UTC', userB.data()?.timeZone ?? 'UTC'];
    const streak = advanceStreak(friendship, call.connectedAt ?? endedAt, zones);
    const last = friendship.lastTalkedAt;
    call.gapDays = last === null ? null : Math.max(0, Math.floor((endedAt - last) / DAY));
    call.streakAfter = streak.weekStreak;
    update = {
      lastTalkedAt: Math.max(last ?? 0, endedAt),
      totalCalls: friendship.totalCalls + 1,
      totalSeconds: friendship.totalSeconds + call.durationSeconds,
      ...streak,
    };
  }
  const missStreak = connected ? 0 : (statsSnap.data()?.missStreak ?? 0) + 1;
  return () => {
    if (update) tx.update(friendshipSnap.ref, update);
    tx.set(statsSnap.ref, { members: friendship.members, missStreak, lastAttemptAt: call.ringingAt });
  };
};

export interface Applied {
  state: CallState;
  changed: boolean;
}

/**
 * The only way a call ever changes. `check` runs inside the transaction and may refuse by throwing.
 * Returns null when there is no such call.
 */
export const applyEvent = async (
  ctx: Ctx,
  callId: string,
  event: CallEvent,
  opts: { at?: Millis; check?: (s: CallState, now: Millis) => void } = {},
): Promise<Applied | null> => {
  const timing = await timingOf(ctx, callId);
  const result = await ctx.db.runTransaction(async (tx) => {
    const prev = await loadCall(ctx, tx, callId);
    if (!prev) return null;
    const now = opts.at ?? ctx.now();
    opts.check?.(prev, now);
    const next = reduceCall(prev, event, now, timing);
    if (!next.changed) return next;
    const finished = next.effects.find((e) => e.type === 'finished');
    const settleWrites = finished ? await settle(ctx, tx, next.state.call, finished.connected, now) : null;
    saveCall(ctx, tx, callId, prev, next.state, now);
    settleWrites?.();
    return next;
  });
  if (!result) return null;
  await runEffects(ctx, callId, result.state.call, result.effects);
  // A reviewer's practice friend is there when they are, and always wants to keep talking.
  if (event.type === 'connected' || event.type === 'vote') {
    const friend = otherMember(result.state.call.members, event.uid);
    if (isPractice(friend)) return applyEvent(ctx, callId, { type: event.type, uid: friend });
  }
  return { state: result.state, changed: result.changed };
};

/** After the commit. Nothing here can undo the change, so failures are logged and passed over. */
const runEffects = async (ctx: Ctx, callId: string, call: CallDoc, effects: CallEffect[]): Promise<void> => {
  const run = async (e: CallEffect): Promise<void> => {
    switch (e.type) {
      case 'wakeAt':
        return ctx.tasks.wakeAt(callId, e.at);
      case 'closeRoom':
        return ctx.rooms.close(call.roomName);
      case 'stopRinging':
        return pushTo(
          ctx,
          e.uid,
          (d) =>
            ctx.push.stopRinging(d, {
              callId,
              eventId: randomUUID(),
              answeredElsewhere: e.exceptDevice !== null,
            }),
          e.exceptDevice,
        );
      case 'missedNote': {
        const friend = otherMember(call.members, e.uid);
        // They may have parted ways while it rang.
        if ((await at(ctx.db).friendship(e.uid, friend).get()).data()?.status !== 'accepted') return;
        return sendNote(ctx, e.uid, {
          title: `Today's ${brand.callNoun} didn't line up`,
          body: 'Want to call back?',
          link: `/friend/${friend}`,
        });
      }
      case 'finished':
        return;
    }
  };
  // Notes go last, so every phone stops ringing before it says that the call didn't line up. Side by side, either could
  // arrive first.
  const isNote = (e: CallEffect) => e.type === 'missedNote';
  await eachSafely('A call follow-up', effects.filter((e) => !isNote(e)), run);
  await eachSafely('A call follow-up', effects.filter(isNote), run);
};

export interface NewCall {
  callId: string;
  members: [string, string];
  kind: CallKind;
  startedBy?: { uid: string; deviceId: string };
}

/** Writes a new call. The caller has already made sure, in this transaction, that both are free. */
export const writeNewCall = (
  ctx: Ctx,
  tx: Transaction,
  o: NewCall,
  timing: CallTiming,
  now: Millis,
): CallState => {
  const r = at(ctx.db);
  const state = newCall(
    { members: o.members, kind: o.kind, roomName: o.callId, startedBy: o.startedBy },
    now,
    timing,
  );
  tx.create(r.call(o.callId), state.call);
  for (const uid of o.members) {
    tx.create(r.part(o.callId, uid), state.parts[uid] ?? emptyPrivate());
    const mine = state.mine[uid];
    if (mine) tx.set(r.myCall(uid), { callId: o.callId, ...mine, updatedAt: now });
  }
  if (ctx.isLocal) tx.set(timingRef(ctx, o.callId), { ...timing });
  return state;
};

/** After the commit: rings everyone who hasn't answered, at the same moment, and sets the timeout. */
export const announceCall = async (ctx: Ctx, callId: string, state: CallState): Promise<void> => {
  const { call } = state;
  const profiles = await ctx.db.getAll(...call.members.map((m) => at(ctx.db).profile(m)));
  const ringing = call.members.filter((m) => state.mine[m]?.phase === 'ringing');
  await Promise.all([
    ...ringing.map((uid) => {
      const friend = otherMember(call.members, uid);
      const profile = profiles[call.members.indexOf(friend)]?.data();
      const caller = {
        id: friend,
        displayName: profile?.displayName ?? 'A friend',
        photoURL: profile?.photoURL ?? null,
      };
      return pushTo(ctx, uid, (d) =>
        ctx.push.incomingCall(d, {
          callId,
          eventId: randomUUID(),
          kind: call.kind,
          caller,
          ringingAt: call.ringingAt,
          ringExpiresAt: call.ringExpiresAt,
        }),
      );
    }),
    ...ringing
      .filter(isPractice)
      .map((uid) => answerCall(ctx, uid, { callId, deviceId: 'practice' }).catch((e) => console.error('A practice friend did not pick up', e))),
    // If this fails, the once-a-minute sweep still ends the call.
    ctx.tasks.wakeAt(callId, call.ringExpiresAt).catch((e) => console.error('A timer could not be set', e)),
  ]);
  ctx.onLocalCall?.(callId);
};

/** Members only. To anyone else the call doesn't exist. */
const memberCheck = (uid: string) => (s: CallState) => {
  if (!s.call.members.includes(uid)) throw new AppError('notFound');
};

const memberEvent = async (
  ctx: Ctx,
  callId: string,
  event: CallEvent & { uid: string },
): Promise<{ ok: true }> => {
  const done = await applyEvent(ctx, callId, event, { check: memberCheck(event.uid) });
  if (!done) throw new AppError('notFound');
  return { ok: true };
};

export const ticketFor = async (
  ctx: Ctx,
  callId: string,
  roomName: string,
  uid: string,
): Promise<AudioTicket> => ({
  callId,
  ...(await ctx.rooms.ticket(roomName, uid)),
});

export const answerCall = async (
  ctx: Ctx,
  uid: string,
  i: { callId: string; deviceId: string },
): Promise<AudioTicket> => {
  const done = await applyEvent(
    ctx,
    i.callId,
    { type: 'answer', uid, deviceId: i.deviceId },
    {
      check: (s, now) => {
        memberCheck(uid)(s);
        const result = checkAnswer(s, uid, i.deviceId, now);
        if (result !== 'ok') throw new AppError(result);
      },
    },
  );
  if (!done) throw new AppError('notFound');
  return ticketFor(ctx, i.callId, done.state.call.roomName, uid);
};

export const declineCall = (ctx: Ctx, uid: string, i: { callId: string }) =>
  memberEvent(ctx, i.callId, { type: 'decline', uid });

export const hangUp = (ctx: Ctx, uid: string, i: { callId: string }) =>
  memberEvent(ctx, i.callId, { type: 'hangUp', uid });

export const voteExtend = (ctx: Ctx, uid: string, i: { callId: string }) =>
  memberEvent(ctx, i.callId, { type: 'vote', uid });

/** With LiveKit, only its signed webhook decides who is connected. */
export const markConnected = async (ctx: Ctx, uid: string, i: { callId: string }): Promise<{ ok: true }> => {
  if (ctx.rooms.kind === 'local') return memberEvent(ctx, i.callId, { type: 'connected', uid });
  const call = (await at(ctx.db).call(i.callId).get()).data();
  if (!call?.members.includes(uid)) throw new AppError('notFound');
  return { ok: true };
};

/** A timer fired, on time, early, late or twice. */
export const tickCall = async (ctx: Ctx, callId: string): Promise<void> => {
  const done = await applyEvent(ctx, callId, { type: 'tick' });
  if (!done || done.changed) return;
  // Clocks differ a little between machines. A slightly early timer waits instead of being wasted.
  const deadline = nextDeadline(done.state, await timingOf(ctx, callId));
  const early = deadline === null ? 0 : deadline - ctx.now();
  if (early > 0 && early <= 3000) {
    await new Promise((resolve) => setTimeout(resolve, early + 20));
    await applyEvent(ctx, callId, { type: 'tick' });
  }
};

/** Ends anything whose timer got lost. */
export const sweepCalls = async (ctx: Ctx): Promise<void> => {
  const live = await ctx.db
    .collection('calls')
    .where('status', 'in', ['ringing', 'connecting', 'active'])
    .get();
  await eachSafely('The call sweep', live.docs, (d) => applyEvent(ctx, d.id, { type: 'tick' }));
};

export const currentCallId = async (ctx: Ctx, uid: string): Promise<string | null> =>
  (await at(ctx.db).myCall(uid).get()).data()?.callId ?? null;

/** Used when two people part ways. While ringing, the friend's phone carries on as usual. */
export const leaveCallWith = async (ctx: Ctx, uid: string, friendUid: string): Promise<void> => {
  const callId = await currentCallId(ctx, uid);
  if (!callId) return;
  const call = (await at(ctx.db).call(callId).get()).data();
  if (call?.members.includes(friendUid)) await applyEvent(ctx, callId, { type: 'hangUp', uid });
};

/** Used when an account goes away: the call must be completely over before its names are removed. */
export const endCallNow = async (ctx: Ctx, uid: string, callId: string): Promise<void> => {
  const done = await applyEvent(ctx, callId, { type: 'hangUp', uid });
  if (done && !isOver(done.state.call))
    await applyEvent(
      ctx,
      callId,
      { type: 'tick' },
      { at: Math.max(ctx.now(), done.state.call.ringExpiresAt) },
    );
};
