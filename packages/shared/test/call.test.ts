import { describe, expect, it } from 'vitest';
import {
  FAST_TIMING, REAL_TIMING as T, checkAnswer, isOver, newCall, nextDeadline, reduceCall,
  type CallEffect, type CallEvent, type CallState, type CallTiming,
} from '../src';
import { MIN, deepFreeze, mulberry32, pick } from './helpers';

const T0 = 1_800_000_000_000;
const S = 1000;
type Step = [at: number, event: CallEvent];
const answer = (uid: string, deviceId = `${uid}-phone`): CallEvent => ({ type: 'answer', uid, deviceId });
const ev = (type: 'decline' | 'connected' | 'disconnected' | 'vote' | 'hangUp', uid: string): CallEvent => ({ type, uid });
const tick: CallEvent = { type: 'tick' };

const fresh = (startedBy?: { uid: string; deviceId: string }) =>
  newCall({ members: ['ann', 'bob'], kind: startedBy ? 'callback' : 'daily', roomName: 'room', ...(startedBy && { startedBy }) }, T0, T);
/** Runs steps at offsets from T0. Inputs are frozen, so any mutation throws. */
const play = (steps: Step[], from: CallState = fresh(), t: CallTiming = T) => {
  let state = deepFreeze(from);
  const effects: CallEffect[] = [];
  for (const [at, event] of steps) {
    const r = reduceCall(state, event, T0 + at, t);
    if (!r.changed) {
      expect(r.state).toBe(state);
      expect(r.effects).toEqual([]);
    }
    state = deepFreeze(r.state);
    effects.push(...r.effects);
  }
  return { state, effects, call: state.call };
};
const types = (e: CallEffect[]) => e.map((x) => x.type);
const finished = (e: CallEffect[]) => e.filter((x) => x.type === 'finished');

const BOTH: Step[] = [[5 * S, answer('ann')], [8 * S, answer('bob')]];
const LIVE: Step[] = [...BOTH, [9 * S, ev('connected', 'ann')], [10 * S, ev('connected', 'bob')]];
const START = 10 * S;
const END = START + 5 * MIN;

describe('ringing', () => {
  it('starts with both phones ringing', () => {
    const s = fresh();
    expect(s.call).toMatchObject({ status: 'ringing', startedBy: null, ringExpiresAt: T0 + 30 * S, outcome: null, extended: false });
    expect(s.mine).toEqual({ ann: { phase: 'ringing', deviceId: null }, bob: { phase: 'ringing', deviceId: null } });
    expect(nextDeadline(s, T)).toBe(T0 + 30 * S);
  });
  it('connects when both answer, and stops their other devices', () => {
    const { call, effects, state } = play(BOTH);
    expect(call).toMatchObject({ status: 'connecting', connectDeadline: T0 + 28 * S, connectedAt: null, endsAt: null });
    expect(effects).toEqual([
      { type: 'stopRinging', uid: 'ann', exceptDevice: 'ann-phone' },
      { type: 'stopRinging', uid: 'bob', exceptDevice: 'bob-phone' },
      { type: 'wakeAt', at: T0 + 28 * S },
    ]);
    expect(nextDeadline(state, T)).toBe(T0 + 28 * S);
  });
  it('accepts both answers in the final second and at the very last moment', () => {
    expect(play([[29_500, answer('ann')], [29_999, answer('bob')]]).call.status).toBe('connecting');
    expect(play([[30 * S, answer('ann')], [30 * S, answer('bob')]]).call.status).toBe('connecting');
    expect(play([[30 * S, answer('ann')], [30 * S, tick], [30 * S, answer('bob')]]).call.status).toBe('missed');
    expect(play([[5 * S, answer('ann')], [30 * S + 1, answer('bob')]]).call.status).toBe('ringing');
  });
  it('is missed when nobody answers, with one quiet note each', () => {
    const { state, effects } = play([[30 * S, tick]]);
    expect(state.call).toMatchObject({ status: 'missed', outcome: 'didntLineUp', endedAt: T0 + 30 * S, durationSeconds: 0, counted: false });
    expect(state.mine).toEqual({ ann: null, bob: null });
    expect(effects.filter((e) => e.type === 'missedNote')).toEqual([{ type: 'missedNote', uid: 'ann' }, { type: 'missedNote', uid: 'bob' }]);
    expect(effects.at(-1)).toEqual({ type: 'finished', counted: false, connected: false });
    expect(nextDeadline(state, T)).toBeNull();
  });
  it('is missed when one answers, and only the other gets a note', () => {
    const { call, effects } = play([[5 * S, answer('ann')], [30 * S, tick]]);
    expect(call.status).toBe('missed');
    expect(effects.filter((e) => e.type === 'missedNote')).toEqual([{ type: 'missedNote', uid: 'bob' }]);
  });
  it('does not send a note to someone who declined', () => {
    const { effects } = play([[5 * S, ev('decline', 'ann')], [6 * S, ev('decline', 'bob')], [30 * S, tick]]);
    expect(types(effects)).toEqual(['stopRinging', 'stopRinging', 'closeRoom', 'finished']);
  });
  it('ignores an early timer', () => expect(play([[29_999, tick]]).call.status).toBe('ringing'));
  it('keeps the first of two devices', () => {
    const { state } = play([[5 * S, answer('ann', 'tablet-1')], [5 * S, answer('ann', 'laptop-1')]]);
    expect(state.parts.ann?.answeredDevice).toBe('tablet-1');
    expect(state.mine.ann).toEqual({ phase: 'answered', deviceId: 'tablet-1' });
    expect(state.call.status).toBe('ringing');
    expect(checkAnswer(state, 'ann', 'tablet-1', T0 + 6 * S)).toBe('ok');
    expect(checkAnswer(state, 'ann', 'laptop-1', T0 + 6 * S)).toBe('otherDevice');
  });
  it('treats the person who started a callback as answered', () => {
    const s = fresh({ uid: 'bob', deviceId: 'bob-phone' });
    expect(s.call.startedBy).toBe('bob');
    expect(s.mine.bob).toEqual({ phase: 'answered', deviceId: 'bob-phone' });
    expect(play([[4 * S, answer('ann')]], s).call.status).toBe('connecting');
  });
  it('cannot be answered after declining or withdrawing', () => {
    const declined = play([[5 * S, ev('decline', 'ann')], [6 * S, answer('ann')], [7 * S, answer('bob')]]);
    expect(declined.call.status).toBe('ringing');
    expect(checkAnswer(declined.state, 'ann', 'ann-phone', T0 + 8 * S)).toBe('tooLate');
    const withdrew = play([[5 * S, answer('ann')], [6 * S, ev('hangUp', 'ann')], [7 * S, answer('bob')], [8 * S, answer('ann')]]);
    expect(withdrew.call.status).toBe('ringing');
    expect(checkAnswer(withdrew.state, 'ann', 'ann-phone', T0 + 9 * S)).toBe('tooLate');
  });
  it('does not let a second device decline a call already answered', () => {
    expect(play([[5 * S, answer('ann')], [6 * S, ev('decline', 'ann')], [7 * S, answer('bob')]]).call.status).toBe('connecting');
  });
  it('reports late answers and strangers as too late', () => {
    expect(checkAnswer(fresh(), 'ann', 'd', T0 + 30 * S)).toBe('ok');
    expect(checkAnswer(fresh(), 'ann', 'd', T0 + 30 * S + 1)).toBe('tooLate');
    expect(checkAnswer(fresh(), 'eve', 'd', T0)).toBe('tooLate');
    expect(checkAnswer(play([[5 * S, answer('ann')], [30 * S, tick]]).state, 'ann', 'ann-phone', T0 + 31 * S)).toBe('tooLate');
    expect(play([[1, answer('eve')], [2, ev('decline', 'eve')], [3, ev('hangUp', 'eve')]]).state).toEqual(fresh());
  });
});

describe('connecting', () => {
  it('starts the five minutes when both are connected', () => {
    const { call, state } = play(LIVE);
    expect(call).toMatchObject({
      status: 'active', connectedAt: T0 + START, endsAt: T0 + END, promptAt: T0 + END - 30 * S, warnAt: null, connectDeadline: null,
    });
    expect(nextDeadline(state, T)).toBe(T0 + END);
  });
  it('copes when one person is connected before the other answers', () => {
    const early: Step[] = [[5 * S, answer('ann')], [6 * S, ev('connected', 'ann')]];
    expect(play(early).call).toEqual(fresh().call);
    expect(play([...early, [8 * S, answer('bob')], [9 * S, ev('connected', 'bob')]]).call).toMatchObject({ status: 'active', connectedAt: T0 + 9 * S });
  });
  it('ignores audio from someone who has not answered', () => {
    const { state } = play([[5 * S, answer('ann')], [6 * S, ev('connected', 'bob')]]);
    expect(state.parts.bob?.connectedAt).toBeNull();
  });
  it('fails after 20 seconds', () => {
    const { call, effects } = play([...BOTH, [9 * S, ev('connected', 'ann')], [28 * S - 1, tick], [28 * S, tick]]);
    expect(call).toMatchObject({ status: 'failed', outcome: 'didntLineUp', endedAt: T0 + 28 * S, durationSeconds: 0 });
    expect(finished(effects)).toEqual([{ type: 'finished', counted: false, connected: false }]);
    expect(types(effects)).toContain('closeRoom');
    expect(types(effects)).not.toContain('missedNote');
  });
  it('does not start after the 20 seconds even if the timer is late', () => {
    const steps: Step[] = [...BOTH, [9 * S, ev('connected', 'ann')]];
    expect(play([...steps, [28 * S, ev('connected', 'bob')]]).call.status).toBe('active');
    expect(play([...steps, [28 * S + 1, ev('connected', 'bob')]]).call.status).toBe('connecting');
    expect(play([...steps, [28 * S + 1, ev('connected', 'bob')], [29 * S, tick]]).call.status).toBe('failed');
  });
  it('needs both at the same time', () => {
    const steps: Step[] = [...BOTH, [9 * S, ev('connected', 'ann')], [10 * S, ev('disconnected', 'ann')], [11 * S, ev('connected', 'bob')]];
    expect(play(steps).call.status).toBe('connecting');
    expect(play([...steps, [12 * S, ev('connected', 'ann')]]).call.connectedAt).toBe(T0 + 12 * S);
  });
  it('fails when someone hangs up, and ignores a late decline', () => {
    expect(play([...BOTH, [9 * S, ev('hangUp', 'bob')]]).call).toMatchObject({ status: 'failed', outcome: 'didntLineUp', endedAt: T0 + 9 * S });
    expect(play([...BOTH, [9 * S, ev('decline', 'bob')]]).call.status).toBe('connecting');
  });
});

describe('talking', () => {
  it('ends at five minutes when nobody votes, even if the timer is late', () => {
    for (const late of [0, 40 * S]) {
      const { call, effects } = play([...LIVE, [END - 1, tick], [END + late, tick]]);
      expect(call).toMatchObject({ status: 'ended', outcome: 'talked', endedAt: T0 + END, durationSeconds: 300, counted: true, extended: false });
      expect(finished(effects)).toEqual([{ type: 'finished', counted: true, connected: true }]);
    }
  });
  it('never lasts longer than allowed when a hang up arrives after the end', () => {
    expect(play([...LIVE, [END + 40 * S, ev('hangUp', 'ann')]]).call).toMatchObject({ endedAt: T0 + END, durationSeconds: 300 });
  });
  it('counts from exactly 60 seconds', () => {
    expect(play([...LIVE, [START + 60 * S - 1, ev('hangUp', 'ann')]]).call).toMatchObject({ status: 'ended', outcome: 'talked', counted: false, durationSeconds: 59 });
    expect(play([...LIVE, [START + 60 * S, ev('hangUp', 'ann')]]).call).toMatchObject({ counted: true, durationSeconds: 60 });
  });
  it('ignores a decline during the call', () => expect(play([...LIVE, [START + S, ev('decline', 'ann')]]).call.status).toBe('active'));

  const V = END - 20 * S;
  it('keeps going when both vote', () => {
    const { call, state, effects } = play([...LIVE, [V, ev('vote', 'ann')], [V + S, ev('vote', 'bob')], [END, tick]]);
    expect(call).toMatchObject({ status: 'active', extended: true, promptAt: null, endsAt: T0 + START + 60 * MIN, warnAt: T0 + START + 59 * MIN });
    expect(effects).toContainEqual({ type: 'wakeAt', at: T0 + START + 60 * MIN });
    expect(play([[START + 60 * MIN - 1, tick]], state).call.status).toBe('active');
    expect(play([[START + 60 * MIN + 9 * S, tick]], state).call).toMatchObject({ status: 'ended', endedAt: T0 + START + 60 * MIN, durationSeconds: 3600 });
    expect(play([[END + MIN, ev('hangUp', 'bob')]], state).call).toMatchObject({ status: 'ended', durationSeconds: 360, extended: true });
  });
  it('ends the same way whether one person voted or nobody did', () => {
    const nobody = play([...LIVE, [END, tick]]);
    for (const uid of ['ann', 'bob']) {
      const voted = play([...LIVE, [V, ev('vote', uid)]]);
      expect(voted.state.call).toEqual(play(LIVE).state.call);
      expect(voted.state.mine).toEqual(play(LIVE).state.mine);
      const end = play([...LIVE, [V, ev('vote', uid)], [V + S, ev('vote', uid)], [END, tick]]);
      expect(end.state.call).toEqual(nobody.state.call);
      expect(end.effects).toEqual(nobody.effects);
    }
  });
  it('accepts votes only while the question is on screen', () => {
    const second = (at: number) => play([...LIVE, [V, ev('vote', 'ann')], [at, ev('vote', 'bob')]]).call.extended;
    expect(second(END - 1)).toBe(true);
    expect(second(END)).toBe(false);
    expect(second(END + S)).toBe(false);
    const first = (at: number) => play([...LIVE, [at, ev('vote', 'ann')], [END - S, ev('vote', 'bob')]]).call.extended;
    expect(first(END - 30 * S)).toBe(true);
    expect(first(END - 30 * S - 1)).toBe(false);
    expect(play([...BOTH, [9 * S, ev('vote', 'ann')]]).state).toEqual(play(BOTH).state);
  });

  it('forgives a short drop', () => {
    const at = START + 100 * S;
    const gone = play([...LIVE, [at, ev('disconnected', 'ann')]]);
    expect(gone.state.call).toEqual(play(LIVE).state.call);
    expect(nextDeadline(gone.state, T)).toBe(T0 + at + 15 * S);
    expect(gone.effects.at(-1)).toEqual({ type: 'wakeAt', at: T0 + at + 15 * S });
    const back = play([[at + 14 * S, ev('connected', 'ann')], [at + 15 * S, tick]], gone.state);
    expect(back.call.status).toBe('active');
    expect(back.call.connectedAt).toBe(T0 + START);
    expect(nextDeadline(back.state, T)).toBe(T0 + END);
  });
  it('ends a call from the moment someone dropped off', () => {
    const at = START + 100 * S;
    const drop: Step[] = [...LIVE, [at, ev('disconnected', 'ann')], [at + 3 * S, ev('disconnected', 'ann')]];
    expect(play([...drop, [at + 15 * S - 1, tick]]).call.status).toBe('active');
    expect(play([...drop, [at + 15 * S, tick]]).call).toMatchObject({ status: 'ended', endedAt: T0 + at, durationSeconds: 100 });
  });
  it('counts only the time both were there', () => {
    const at = START + 55 * S;
    expect(play([...LIVE, [at, ev('disconnected', 'ann')], [at + 10 * S, ev('hangUp', 'bob')]]).call).toMatchObject({ counted: false, durationSeconds: 55 });
    // Bob left first, though Ann is listed first.
    const both: Step[] = [...LIVE, [at, ev('disconnected', 'bob')], [at + 10 * S, ev('disconnected', 'ann')], [at + 40 * S, tick]];
    expect(play(both).call).toMatchObject({ counted: false, durationSeconds: 55 });
  });
  it('uses the timing it is given', () => {
    const { call } = play([...LIVE, [START + 15 * S, tick]], fresh(), FAST_TIMING);
    expect(call).toMatchObject({ status: 'ended', durationSeconds: 15, counted: true });
  });
});

describe('late, repeated and out-of-order events', () => {
  const everything: CallEvent[] = [tick, ...['ann', 'bob', 'eve'].flatMap((u) => [
    answer(u), ev('decline', u), ev('connected', u), ev('disconnected', u), ev('vote', u), ev('hangUp', u),
  ])];
  it('change nothing once a call is over', () => {
    const over = [
      play([[30 * S, tick]]), play([...BOTH, [28 * S, tick]]), play([...LIVE, [END, tick]]), play([...LIVE, [START + S, ev('hangUp', 'bob')]]),
    ];
    for (const { state } of over)
      for (const e of everything)
        for (const at of [0, 40 * S, 2 * END]) expect(reduceCall(state, e, T0 + at, T)).toEqual({ state, effects: [], changed: false });
  });
  it('do nothing when the same event comes twice', () => {
    for (let n = 1; n <= LIVE.length; n++) {
      const once = play(LIVE.slice(0, n)).state;
      const [at, event] = LIVE[n - 1] as Step;
      expect(reduceCall(once, event, T0 + at + 1, T).changed).toBe(false);
    }
  });
  it('do nothing when a timer from an earlier stage fires late', () => {
    expect(play([...BOTH, [27 * S, tick]]).call.status).toBe('connecting');
    expect(play([...LIVE, [30 * S, tick], [31 * S, tick]]).call.status).toBe('active');
  });
  it('do nothing for a disconnect before a connect', () => {
    expect(play([...BOTH, [9 * S, ev('disconnected', 'ann')]]).state).toEqual(play(BOTH).state);
  });
});

describe('privacy while ringing', () => {
  /** What Bob can read at each moment: the shared document and his own entry. */
  const bobSees = (ann: Step[], bob: Step[], end: number, from?: CallState) => {
    const steps = [...ann, ...bob, [end, tick] as Step].sort((a, b) => a[0] - b[0]);
    return Array.from({ length: Math.ceil(end / 500) + 1 }, (_, i) => {
      const at = Math.min(i * 500, end);
      const { state } = play(steps.filter(([t]) => t <= at), from);
      return { at, call: state.call, mine: state.mine.bob };
    });
  };
  const secrets: [string, Step[]][] = [
    ['declines', [[7 * S, ev('decline', 'ann')]]],
    ['declines twice', [[7 * S, ev('decline', 'ann')], [8 * S, ev('decline', 'ann')]]],
    ['declines after time ran out', [[30 * S + 100, ev('decline', 'ann')]]],
    ['answers alone', [[7 * S, answer('ann')]]],
    ['answers and joins the audio', [[7 * S, answer('ann')], [8 * S, ev('connected', 'ann')], [12 * S, ev('disconnected', 'ann')]]],
    ['answers and withdraws', [[7 * S, answer('ann')], [9 * S, ev('connected', 'ann')], [12 * S, ev('hangUp', 'ann')]]],
    ['tries to answer after declining', [[7 * S, ev('decline', 'ann')], [9 * S, answer('ann')], [10 * S, ev('connected', 'ann')]]],
  ];
  const end = 30 * S + 400;
  it.each(secrets)('Bob, ignoring the ring, cannot tell that Ann %s', (_, ann) => {
    const seen = bobSees(ann, [], end);
    expect(seen).toEqual(bobSees([], [], end));
    expect(seen.at(-1)?.call).toMatchObject({ status: 'missed', endedAt: T0 + end });
  });
  it.each(secrets.filter(([name]) => !/^answers (alone|and joins)/.test(name)))('Bob, having answered, cannot tell that Ann %s', (_, ann) => {
    for (const at of [3 * S, 10 * S, 20 * S]) {
      const bob: Step[] = [[at, answer('bob')], [at + S, ev('connected', 'bob')]];
      if (at < 12 * S && ann.some(([, e]) => e.type === 'hangUp')) continue; // Here they really did connect.
      expect(bobSees(ann, bob, end)).toEqual(bobSees([], bob, end));
    }
  });
  it('Bob, having declined, cannot tell what Ann did', () => {
    for (const [, ann] of secrets) expect(bobSees(ann, [[4 * S, ev('decline', 'bob')]], end)).toEqual(bobSees([], [[4 * S, ev('decline', 'bob')]], end));
  });
  it('a withdrawn callback looks like one that simply was not answered', () => {
    const from = fresh({ uid: 'ann', deviceId: 'ann-phone' });
    expect(bobSees([[6 * S, ev('hangUp', 'ann')]], [], end, from)).toEqual(bobSees([], [], end, from));
    const bob: Step[] = [[9 * S, answer('bob')]];
    expect(bobSees([[6 * S, ev('hangUp', 'ann')]], bob, end, from).at(-1)?.call.status).toBe('missed');
  });
  it('no field of the shared document names a choice', () => {
    expect(JSON.stringify(play([[7 * S, ev('decline', 'ann')], [30 * S, tick]]).call)).not.toMatch(/declin|answer|vote|left/i);
  });
});

describe('random events', () => {
  const NEXT: Record<string, string[]> = {
    ringing: ['ringing', 'connecting', 'missed'], connecting: ['connecting', 'active', 'failed'], active: ['active', 'ended'],
  };
  it('never break the rules', () => {
    const rng = mulberry32(31);
    const reached = new Set<string>();
    for (let n = 0; n < 4000; n++) {
      let s = deepFreeze(fresh(rng() < 0.2 ? { uid: 'ann', deviceId: 'd0' } : undefined));
      let now = T0;
      let ends = 0;
      const polite = rng() < 0.7;
      for (let i = 0; i < 40; i++) {
        const due = nextDeadline(s, T);
        const r = rng();
        if (due !== null && r < 0.12) now = Math.max(now, due + pick(rng, [-1, 0, 1, 20 * S]));
        else if (s.call.status === 'active' && s.call.promptAt && r < 0.3) now = Math.max(now, s.call.promptAt + Math.floor(rng() * 31 * S));
        else now += Math.floor(rng() * 4 * S);
        const at = rng() < 0.1 ? now - Math.floor(rng() * 3 * S) : now;
        const uid = pick(rng, ['ann', 'bob']);
        const kind = pick(rng, ['answer', 'answer', 'connected', 'connected', 'vote', 'vote', 'tick', 'disconnected', ...(polite ? [] : ['decline', 'hangUp'])] as const);
        const event: CallEvent = kind === 'tick' ? tick : kind === 'answer' ? answer(uid, pick(rng, ['d0', 'd1'])) : ev(kind as 'vote', uid);
        const before = s;
        const res = reduceCall(before, event, at, T);
        s = deepFreeze(res.state);
        const c = s.call;
        reached.add(c.extended ? `${c.status} extended` : c.status);

        if (isOver(before.call)) expect(res).toEqual({ state: before, effects: [], changed: false });
        else expect(NEXT[before.call.status]).toContain(c.status);
        if (!res.changed) expect(s).toBe(before);
        if (before.call.status === 'ringing' && c.status === 'ringing') expect(c).toEqual(before.call);
        const fin = finished(res.effects);
        ends += fin.length;
        expect(fin.length).toBe(isOver(c) && !isOver(before.call) ? 1 : 0);
        expect(nextDeadline(s, T) === null).toBe(isOver(c));

        if (c.status === 'connecting' || c.status === 'active')
          for (const p of Object.values(s.parts)) expect(p.answeredAt !== null && p.declinedAt === null).toBe(true);
        if (c.connectedAt !== null) {
          expect(c.endsAt).toBe(c.connectedAt + (c.extended ? 60 * MIN : 5 * MIN));
          expect(c.durationSeconds).toBeLessThanOrEqual(c.extended ? 3600 : 300);
        }
        if (c.extended) expect(Object.values(s.parts).every((p) => p.votedAt !== null)).toBe(true);
        if (isOver(c)) {
          expect(s.mine).toEqual({ ann: null, bob: null });
          expect(c.outcome).toBe(c.status === 'ended' ? 'talked' : 'didntLineUp');
          expect(c.counted).toBe(c.status === 'ended' && (c.endedAt as number) - (c.connectedAt as number) >= 60 * S);
          if (c.endsAt !== null) expect(c.endedAt).toBeLessThanOrEqual(c.endsAt);
        }
      }
      // Timers alone must always bring a call to its end.
      for (let i = 0; i < 5 && !isOver(s.call); i++) {
        const r = reduceCall(s, tick, Math.max(now, nextDeadline(s, T) as number), T);
        ends += finished(r.effects).length;
        s = deepFreeze(r.state);
      }
      expect(isOver(s.call)).toBe(true);
      expect(ends).toBe(1);
    }
    expect([...reached].sort()).toEqual(['active', 'active extended', 'connecting', 'ended', 'ended extended', 'failed', 'missed', 'ringing']);
  });
});
