import type { CallTiming } from './timing';
import type { CallDoc, CallPrivateDoc, Millis, MyCallState } from './types';

/**
 * The life of one call, as a pure function. Every event may arrive late, twice or out of order;
 * anything that doesn't apply returns the same state and no effects.
 *
 * Privacy: while a call is ringing, `call` must not change because of what ONE person did. The
 * other person listens to that document. Single answers and declines live in `parts` and `mine`.
 */
export interface CallState {
  call: CallDoc;
  parts: Record<string, CallPrivateDoc>;
  /** What each person's own devices should see. null means the call is over for them. */
  mine: Record<string, Omit<MyCallState, 'callId' | 'updatedAt'> | null>;
}

export type CallEvent =
  | { type: 'answer'; uid: string; deviceId: string }
  | { type: 'decline'; uid: string }
  | { type: 'connected'; uid: string }
  | { type: 'disconnected'; uid: string }
  | { type: 'vote'; uid: string }
  | { type: 'hangUp'; uid: string }
  /** A timer fired. Which deadline it means is worked out from the state and the clock. */
  | { type: 'tick' };

export type CallEffect =
  /** Tell this person's devices to stop ringing. `exceptDevice` answered. */
  | { type: 'stopRinging'; uid: string; exceptDevice: string | null }
  /** Send a tick at this time. */
  | { type: 'wakeAt'; at: Millis }
  | { type: 'closeRoom' }
  /** The quiet "Want to call back?" note. */
  | { type: 'missedNote'; uid: string }
  /** The call reached a final state. Sent exactly once. */
  | { type: 'finished'; counted: boolean; connected: boolean };

export type AnswerResult = 'ok' | 'tooLate' | 'otherDevice';

export interface Reduced {
  state: CallState;
  effects: CallEffect[];
  changed: boolean;
}

export const emptyPrivate = (): CallPrivateDoc => ({
  answeredAt: null,
  answeredDevice: null,
  declinedAt: null,
  connectedAt: null,
  leftAt: null,
  votedAt: null,
});

export const newCall = (
  o: {
    members: [string, string];
    kind: CallDoc['kind'];
    roomName: string;
    /** Whoever pressed "call" has already answered. */
    startedBy?: { uid: string; deviceId: string };
  },
  now: Millis,
  t: CallTiming,
): CallState => {
  const state: CallState = {
    call: {
      members: o.members,
      kind: o.kind,
      status: 'ringing',
      startedBy: o.startedBy?.uid ?? null,
      ringingAt: now,
      ringExpiresAt: now + t.ringMs,
      connectDeadline: null,
      connectedAt: null,
      promptAt: null,
      endsAt: null,
      warnAt: null,
      endedAt: null,
      extended: false,
      roomName: o.roomName,
      durationSeconds: 0,
      counted: false,
      outcome: null,
      gapDays: null,
      streakAfter: null,
    },
    parts: { [o.members[0]]: emptyPrivate(), [o.members[1]]: emptyPrivate() },
    mine: {
      [o.members[0]]: { phase: 'ringing', deviceId: null },
      [o.members[1]]: { phase: 'ringing', deviceId: null },
    },
  };
  if (o.startedBy) {
    const { uid, deviceId } = o.startedBy;
    state.parts[uid] = { ...emptyPrivate(), answeredAt: now, answeredDevice: deviceId };
    state.mine[uid] = { phase: 'answered', deviceId };
  }
  return state;
};

export const isOver = (c: Pick<CallDoc, 'status'>): boolean =>
  c.status === 'missed' || c.status === 'failed' || c.status === 'ended';

/** The next moment the server must act, or null when the call is over. */
export const nextDeadline = (s: CallState, t: CallTiming): Millis | null => {
  const c = s.call;
  if (c.status === 'ringing') return c.ringExpiresAt;
  if (c.status === 'connecting') return c.connectDeadline;
  if (c.status !== 'active') return null;
  const drops = Object.values(s.parts).flatMap((p) => (p.leftAt === null ? [] : [p.leftAt + t.dropGraceMs]));
  return Math.min(c.endsAt as Millis, ...drops);
};

/** Can this person's answer still be accepted? Worked out before the reducer runs. */
export const checkAnswer = (s: CallState, uid: string, deviceId: string, now: Millis): AnswerResult => {
  const p = s.parts[uid];
  if (!p || p.declinedAt !== null) return 'tooLate';
  if (p.answeredAt !== null && !isOver(s.call)) return p.answeredDevice === deviceId ? 'ok' : 'otherDevice';
  return s.call.status === 'ringing' && now <= s.call.ringExpiresAt ? 'ok' : 'tooLate';
};

export const reduceCall = (prev: CallState, event: CallEvent, now: Millis, t: CallTiming): Reduced => {
  const same: Reduced = { state: prev, effects: [], changed: false };
  if (isOver(prev.call)) return same;

  const call: CallDoc = { ...prev.call };
  const parts: CallState['parts'] = Object.fromEntries(Object.entries(prev.parts).map(([k, v]) => [k, { ...v }]));
  const mine: CallState['mine'] = { ...prev.mine };
  const effects: CallEffect[] = [];
  const done = (): Reduced => ({ state: { call, parts, mine }, effects, changed: true });

  const finish = (status: 'missed' | 'failed' | 'ended', at: Millis): Reduced => {
    const connected = call.connectedAt !== null;
    call.status = status;
    call.endedAt = at;
    call.outcome = connected ? 'talked' : 'didntLineUp';
    const length = connected ? Math.max(0, at - (call.connectedAt as Millis)) : 0;
    call.durationSeconds = Math.floor(length / 1000);
    call.counted = connected && length >= t.minCountedMs;
    for (const uid of call.members) {
      const p = parts[uid] as CallPrivateDoc;
      if (status === 'missed' && mine[uid]?.phase === 'ringing')
        effects.push({ type: 'stopRinging', uid, exceptDevice: null });
      if (status === 'missed' && p.answeredAt === null && p.declinedAt === null) effects.push({ type: 'missedNote', uid });
      mine[uid] = null;
    }
    effects.push({ type: 'closeRoom' }, { type: 'finished', counted: call.counted, connected });
    return done();
  };

  /**
   * Talking stops when the first person leaves or time runs out, even if the server hears about it
   * later. Otherwise a late timer or a drop could make a call count that shouldn't.
   */
  const talkEnd = (): Millis =>
    Math.min(now, call.endsAt as Millis, ...Object.values(parts).flatMap((x) => (x.leftAt === null ? [] : [x.leftAt])));

  const startIfBothConnected = (): void => {
    if (call.status !== 'connecting' || now > (call.connectDeadline as Millis)) return;
    if (!call.members.every((m) => (parts[m] as CallPrivateDoc).connectedAt !== null)) return;
    call.status = 'active';
    call.connectDeadline = null;
    call.connectedAt = now;
    call.endsAt = now + t.callMs;
    call.promptAt = call.endsAt - t.promptMs;
    effects.push({ type: 'wakeAt', at: call.endsAt });
  };

  if (event.type === 'tick') {
    if (call.status === 'ringing') return now >= call.ringExpiresAt ? finish('missed', now) : same;
    if (call.status === 'connecting') return now >= (call.connectDeadline as Millis) ? finish('failed', now) : same;
    return now >= (nextDeadline(prev, t) as Millis) ? finish('ended', talkEnd()) : same;
  }

  const p = parts[event.uid];
  if (!p) return same;

  switch (event.type) {
    case 'answer': {
      if (call.status !== 'ringing' || now > call.ringExpiresAt || p.declinedAt !== null || p.answeredAt !== null) return same;
      p.answeredAt = now;
      p.answeredDevice = event.deviceId;
      mine[event.uid] = { phase: 'answered', deviceId: event.deviceId };
      effects.push({ type: 'stopRinging', uid: event.uid, exceptDevice: event.deviceId });
      if (call.members.every((m) => (parts[m] as CallPrivateDoc).answeredAt !== null && parts[m]?.declinedAt === null)) {
        call.status = 'connecting';
        call.connectDeadline = now + t.connectMs;
        effects.push({ type: 'wakeAt', at: call.connectDeadline });
        startIfBothConnected();
      }
      return done();
    }
    case 'decline':
    case 'hangUp': {
      if (call.status === 'active') return event.type === 'hangUp' ? finish('ended', talkEnd()) : same;
      if (call.status === 'connecting') return event.type === 'hangUp' ? finish('failed', now) : same;
      if (p.declinedAt !== null || (event.type === 'decline' && p.answeredAt !== null)) return same;
      // Still ringing. The friend's phone keeps ringing until the normal timeout, so nothing shows.
      p.declinedAt = now;
      mine[event.uid] = { phase: 'dismissed', deviceId: null };
      effects.push({ type: 'stopRinging', uid: event.uid, exceptDevice: null });
      return done();
    }
    case 'connected': {
      if (p.answeredAt === null || p.declinedAt !== null) return same;
      if (p.connectedAt !== null && p.leftAt === null) return same;
      p.connectedAt ??= now;
      p.leftAt = null;
      startIfBothConnected();
      return done();
    }
    case 'disconnected': {
      if (p.connectedAt === null || p.leftAt !== null) return same;
      if (call.status === 'active') {
        p.leftAt = now;
        effects.push({ type: 'wakeAt', at: now + t.dropGraceMs });
      } else p.connectedAt = null;
      return done();
    }
    case 'vote': {
      if (call.status !== 'active' || call.extended || p.votedAt !== null) return same;
      if (now < (call.promptAt as Millis) || now >= (call.endsAt as Millis)) return same;
      p.votedAt = now;
      if (call.members.every((m) => (parts[m] as CallPrivateDoc).votedAt !== null)) {
        call.extended = true;
        call.promptAt = null;
        call.endsAt = (call.connectedAt as Millis) + t.extendedMaxMs;
        call.warnAt = call.endsAt - t.extendedWarnMs;
        effects.push({ type: 'wakeAt', at: call.endsAt });
      }
      return done();
    }
  }
};
