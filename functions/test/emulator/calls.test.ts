import { doc, getDoc } from 'firebase/firestore';
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { REAL_TIMING as T, type CallKind } from '@app/shared';
import { TrackType, type WebhookEvent } from 'livekit-server-sdk';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  announceCall,
  answerCall,
  declineCall,
  hangUp,
  markConnected,
  sweepCalls,
  tickCall,
  voteExtend,
  writeNewCall,
} from '../../src/core/calls';
import { newId } from '../../src/core/db';
import { handleWebhook } from '../../src/services/webhook';
import { DEVICE, everything, expectError, makeWorld, rulesFor, START, type World } from './world';

const w: World = makeWorld('calls');
let rules: RulesTestEnvironment;
beforeAll(async () => {
  rules = await rulesFor(w.projectId);
});
afterAll(async () => {
  await rules.cleanup();
  await w.close();
});
beforeEach(async () => {
  await w.clear();
  await w.addUser('ann');
  await w.addUser('bob');
  await w.addUser('eve');
  await w.befriend('ann', 'bob');
});

const ring = async (kind: CallKind = 'daily', startedBy?: string): Promise<string> => {
  const callId = newId();
  const state = await w.db.runTransaction(async (tx) =>
    writeNewCall(
      w.ctx,
      tx,
      {
        callId,
        members: ['ann', 'bob'],
        kind,
        startedBy: startedBy ? { uid: startedBy, deviceId: DEVICE } : undefined,
      },
      T,
      w.clock.now,
    ),
  );
  await announceCall(w.ctx, callId, state);
  return callId;
};
const wait = (ms: number) => void (w.clock.now += ms);
const answer = (callId: string, uid: string, deviceId = DEVICE) =>
  answerCall(w.ctx, uid, { callId, deviceId });
const connect = (callId: string, uid: string) => markConnected(w.ctx, uid, { callId });
const talking = async (): Promise<string> => {
  const id = await ring();
  await Promise.all([answer(id, 'ann'), answer(id, 'bob')]);
  await connect(id, 'ann');
  await connect(id, 'bob');
  return id;
};
const myCall = async (uid: string) => (await w.r.myCall(uid).get()).data();

describe('ringing', () => {
  it('rings both people at once and sets a timer', async () => {
    const id = await ring();
    expect(
      w
        .pushes('incomingCall')
        .map((p) => p.uid)
        .sort(),
    ).toEqual(['ann', 'bob']);
    expect(w.pushes('incomingCall', 'ann')[0]?.payload).toMatchObject({
      callId: id,
      caller: { id: 'bob', displayName: 'Name of bob' },
    });
    expect(w.wakes).toEqual([{ callId: id, at: START + T.ringMs }]);
    expect(await myCall('ann')).toMatchObject({ callId: id, phase: 'ringing' });
  });

  it('connects when both answer, and the five minutes start when both are heard', async () => {
    const id = await ring();
    const ticket = await answer(id, 'ann');
    expect(ticket).toEqual({ callId: id, token: `t.${id}.ann`, url: null, roomName: id });
    wait(4000);
    await answer(id, 'bob');
    expect((await w.call(id)).status).toBe('connecting');
    await connect(id, 'ann');
    expect((await w.call(id)).status).toBe('connecting');
    wait(3000);
    await connect(id, 'bob');
    expect(await w.call(id)).toMatchObject({
      status: 'active',
      connectedAt: w.clock.now,
      endsAt: w.clock.now + T.callMs,
    });
    expect(w.wakes.at(-1)).toEqual({ callId: id, at: w.clock.now + T.callMs });
  });

  it('accepts two answers in the final millisecond, and none after it', async () => {
    const id = await ring();
    wait(T.ringMs);
    await Promise.all([answer(id, 'ann'), answer(id, 'bob')]);
    expect((await w.call(id)).status).toBe('connecting');
    await w.clear();
    await w.addUser('ann');
    await w.addUser('bob');
    const late = await ring();
    wait(T.ringMs + 1);
    const words = await expectError(answer(late, 'ann'), 'tooLate');
    expect(words).toBe('This call has already wrapped up.');
  });

  it('gives a call to one device only, and stops the others', async () => {
    await w.addDevice('ann', 'device-two');
    const id = await ring();
    await answer(id, 'ann');
    await expectError(answer(id, 'ann', 'device-two'), 'otherDevice');
    await answer(id, 'ann'); // The same device may ask again.
    expect(w.pushes('stopRinging')).toEqual([
      expect.objectContaining({
        uid: 'ann',
        deviceId: 'device-two',
        payload: expect.objectContaining({ answeredElsewhere: true }),
      }),
    ]);
  });

  it('ends quietly when one or nobody answers', async () => {
    const id = await ring();
    await answer(id, 'ann');
    wait(T.ringMs);
    await tickCall(w.ctx, id);
    expect(await w.call(id)).toMatchObject({ status: 'missed', outcome: 'didntLineUp', counted: false });
    expect(await myCall('ann')).toBeUndefined();
    expect(await myCall('bob')).toBeUndefined();
    expect(w.closed).toEqual([id]);
    // Only the person who missed it hears about it.
    expect(w.pushes('note').map((p) => [p.uid, p.payload.body, p.payload.link])).toEqual([
      ['bob', 'Want to call back?', '/friend/ann'],
    ]);
    expect((await w.r.pairStats('ann', 'bob').get()).data()?.missStreak).toBe(1);
    const again = await ring();
    wait(T.ringMs);
    await tickCall(w.ctx, again);
    expect((await w.r.pairStats('ann', 'bob').get()).data()?.missStreak).toBe(2);
  });

  it('sends no note to someone who turned notes off', async () => {
    await w.r.user('bob').update({ notificationsEnabled: false });
    const id = await ring();
    await answer(id, 'ann');
    wait(T.ringMs);
    await tickCall(w.ctx, id);
    expect(w.pushes('note')).toEqual([]);
  });

  it('a second answer after saying no is too late', async () => {
    const id = await ring();
    await declineCall(w.ctx, 'ann', { callId: id });
    await expectError(answer(id, 'ann'), 'tooLate');
    await answer(id, 'bob');
    expect((await w.call(id)).status).toBe('ringing');
    // Picking up and then hanging up while it still rings is a no as well.
    const next = await ring('callback', 'ann');
    await hangUp(w.ctx, 'ann', { callId: next });
    await expectError(answer(next, 'ann'), 'tooLate');
  });

  it("is invisible to strangers, who can't act on it either", async () => {
    const id = await ring();
    await expectError(answer(id, 'eve'), 'notFound');
    for (const act of [declineCall, hangUp, voteExtend, markConnected])
      await expectError(act(w.ctx, 'eve', { callId: id }), 'notFound');
    await expectError(answer('no-such-call', 'ann'), 'notFound');
  });

  it("never touches a newer call's state", async () => {
    const old = await ring();
    await w.r.myCall('ann').set({ callId: 'newer', phase: 'answered', deviceId: 'x', updatedAt: 1 });
    await answer(old, 'ann');
    await answer(old, 'bob');
    await hangUp(w.ctx, 'bob', { callId: old });
    expect(await myCall('ann')).toEqual({ callId: 'newer', phase: 'answered', deviceId: 'x', updatedAt: 1 });
    expect(await myCall('bob')).toBeUndefined();
  });
});

describe('a decline', () => {
  /** What Bob's app could possibly read, decided by the real rules, with each document's update time. */
  const visibleToBob = async () => {
    const db = rules.authenticatedContext('bob').firestore();
    const all = await everything(w);
    const can = await Promise.all(
      all.map((d) =>
        getDoc(doc(db, d.path)).then(
          () => true,
          () => false,
        ),
      ),
    );
    return all.filter((_, i) => can[i]);
  };

  const story = async (act: 'decline' | 'answer' | 'nothing', bobAnswers: boolean) => {
    await w.clear();
    await w.addUser('ann');
    await w.addUser('bob');
    await w.befriend('ann', 'bob');
    // Fixed ID, so the two stories can be compared word for word.
    const state = await w.db.runTransaction(async (tx) =>
      writeNewCall(w.ctx, tx, { callId: 'the-call', members: ['ann', 'bob'], kind: 'daily' }, T, w.clock.now),
    );
    await announceCall(w.ctx, 'the-call', state);
    if (bobAnswers) await answer('the-call', 'bob');
    const before = await visibleToBob();
    wait(5000);
    if (act === 'decline') await declineCall(w.ctx, 'ann', { callId: 'the-call' });
    if (act === 'answer') await answer('the-call', 'ann');
    const after = await visibleToBob();
    if (act === 'answer') return { before, after, end: null, pushes: null, wakes: null };
    wait(T.ringMs - 5000);
    await tickCall(w.ctx, 'the-call');
    const end = (await visibleToBob()).map(({ path, data }) => ({ path, data }));
    const pushes = w.sent
      .filter((s) => s.uid === 'bob')
      .map((s) => ({ ...s, payload: { ...s.payload, eventId: null } }));
    return { before, after, end, pushes, wakes: [...w.wakes] };
  };

  it.each([false, true])('cannot be told apart from no answer (friend picked up: %s)', async (bobAnswers) => {
    const declined = await story('decline', bobAnswers);
    // Not one readable document changed, not even its update time.
    expect(declined.after).toEqual(declined.before);
    expect(declined.before.map((d) => d.path)).toEqual(
      expect.arrayContaining([
        'calls/the-call',
        'friendships/ann_bob',
        'publicProfiles/ann',
        'users/bob/state/call',
      ]),
    );
    const silent = await story('nothing', bobAnswers);
    expect(declined.end).toEqual(silent.end);
    expect(declined.pushes).toEqual(silent.pushes);
    // The phone stops ringing before the note arrives, every time.
    if (!bobAnswers) expect(silent.pushes?.map((p) => p.type).slice(-2)).toEqual(['stopRinging', 'note']);
    expect(declined.wakes).toEqual(silent.wakes);
  });

  it('one answer changes nothing the friend can read', async () => {
    const s = await story('answer', false);
    expect(s.after).toEqual(s.before);
  });

  it("stops the decliner's own phones and sends them no note", async () => {
    await w.addDevice('ann', 'device-two');
    const id = await ring();
    await declineCall(w.ctx, 'ann', { callId: id });
    expect(w.pushes('stopRinging').map((p) => p.uid)).toEqual(['ann', 'ann']);
    expect(await myCall('ann')).toMatchObject({ phase: 'dismissed' });
    wait(T.ringMs);
    await tickCall(w.ctx, id);
    expect(w.pushes('note').map((p) => p.uid)).toEqual(['bob']);
    expect(JSON.stringify(w.sent)).not.toMatch(/declin/i);
  });
});

describe('connecting', () => {
  it('gives up after 20 seconds', async () => {
    const id = await ring();
    await answer(id, 'ann');
    await answer(id, 'bob');
    await connect(id, 'ann');
    wait(T.connectMs);
    await tickCall(w.ctx, id);
    expect(await w.call(id)).toMatchObject({ status: 'failed', outcome: 'didntLineUp' });
    expect(w.closed).toEqual([id]);
  });
  it('ends if someone hangs up', async () => {
    const id = await ring();
    await answer(id, 'ann');
    await answer(id, 'bob');
    await hangUp(w.ctx, 'ann', { callId: id });
    expect((await w.call(id)).status).toBe('failed');
  });
});

describe('talking', () => {
  it('ends by itself at five minutes and updates the friendship once', async () => {
    const id = await talking();
    wait(T.callMs);
    await Promise.all([tickCall(w.ctx, id), tickCall(w.ctx, id), sweepCalls(w.ctx)]);
    await tickCall(w.ctx, id);
    expect(await w.call(id)).toMatchObject({
      status: 'ended',
      outcome: 'talked',
      counted: true,
      durationSeconds: 300,
      gapDays: null,
      streakAfter: 1,
    });
    expect((await w.r.friendship('ann', 'bob').get()).data()).toMatchObject({
      totalCalls: 1,
      totalSeconds: 300,
      weekStreak: 1,
      lastTalkedAt: w.clock.now,
      lastStreakWeek: '2027-W02',
    });
    expect(w.closed).toEqual([id]);
    expect(await myCall('ann')).toBeUndefined();
  });

  it('keeps the streak going the next week and remembers the gap', async () => {
    await talking().then((id) => (wait(T.callMs), tickCall(w.ctx, id)));
    wait(6 * 86_400_000);
    const id = await talking();
    wait(T.callMs);
    await tickCall(w.ctx, id);
    expect(await w.call(id)).toMatchObject({ gapDays: 6, streakAfter: 2 });
    expect((await w.r.friendship('ann', 'bob').get()).data()).toMatchObject({
      totalCalls: 2,
      totalSeconds: 600,
      weekStreak: 2,
    });
  });

  it('does not count a very short call, but does count as having connected', async () => {
    await w.r.pairStats('ann', 'bob').set({ members: ['ann', 'bob'], missStreak: 3, lastAttemptAt: 0 });
    const id = await talking();
    wait(59_000);
    await hangUp(w.ctx, 'bob', { callId: id });
    expect(await w.call(id)).toMatchObject({
      status: 'ended',
      outcome: 'talked',
      counted: false,
      streakAfter: null,
    });
    expect((await w.r.friendship('ann', 'bob').get()).data()).toMatchObject({
      totalCalls: 0,
      lastTalkedAt: null,
    });
    expect((await w.r.pairStats('ann', 'bob').get()).data()?.missStreak).toBe(0);
  });

  it('keeps going only when both say yes', async () => {
    const id = await talking();
    await voteExtend(w.ctx, 'ann', { callId: id }); // Too early, so it's ignored.
    wait(T.callMs - T.promptMs);
    await Promise.all([voteExtend(w.ctx, 'ann', { callId: id }), voteExtend(w.ctx, 'bob', { callId: id })]);
    const call = await w.call(id);
    expect(call).toMatchObject({ extended: true, promptAt: null });
    wait(T.promptMs);
    await tickCall(w.ctx, id); // The old five-minute timer changes nothing.
    expect((await w.call(id)).status).toBe('active');
    await hangUp(w.ctx, 'ann', { callId: id });
    expect(await w.call(id)).toMatchObject({ status: 'ended', durationSeconds: 300 });
  });

  it('stops an extended call after an hour', async () => {
    const id = await talking();
    wait(T.callMs - 1000);
    await voteExtend(w.ctx, 'ann', { callId: id });
    await voteExtend(w.ctx, 'bob', { callId: id });
    expect(w.wakes.at(-1)?.at).toBe(((await w.call(id)).connectedAt as number) + T.extendedMaxMs);
    w.clock.now = w.wakes.at(-1)?.at as number;
    await tickCall(w.ctx, id);
    expect(await w.call(id)).toMatchObject({ status: 'ended', durationSeconds: 3600 });
  });

  it('one yes, a late yes and no yes all end the same way', async () => {
    const endings = [];
    for (const votes of [[], ['ann'], ['bob'], ['late']]) {
      const id = await talking();
      wait(T.callMs - 1000);
      const before = await w.r.call(id).get();
      for (const v of votes) if (v !== 'late') await voteExtend(w.ctx, v, { callId: id });
      // A single vote isn't visible while they talk.
      expect((await w.r.call(id).get()).updateTime).toEqual(before.updateTime);
      wait(1000);
      if (votes[0] === 'late') {
        await voteExtend(w.ctx, 'ann', { callId: id });
        await voteExtend(w.ctx, 'bob', { callId: id });
      }
      await tickCall(w.ctx, id);
      const { status, extended, durationSeconds, outcome, counted } = await w.call(id);
      endings.push({ status, extended, durationSeconds, outcome, counted });
    }
    expect(new Set(endings.map((e) => JSON.stringify(e))).size).toBe(1);
    expect(endings[0]).toMatchObject({ status: 'ended', extended: false });
    // Four calls. In each, both people answer at once, and the emulator can take 3 to 7 seconds to sort that out.
  }, 60_000);

  it('a timer that is a moment early waits instead of being wasted', async () => {
    const id = await talking();
    const early = 150;
    const from = Date.now();
    w.clock.now += T.callMs - early;
    const base = w.clock.now;
    const real = { ...w.ctx, now: () => base + (Date.now() - from) };
    await tickCall(real, id);
    expect((await w.call(id)).status).toBe('ended');
  });

  it('the sweep finishes a call whose timer was lost, and one broken call does not stop it', async () => {
    const id = await talking();
    await w.db.doc('calls/aaa-broken').set({ status: 'ringing' });
    wait(T.callMs + 90_000);
    await sweepCalls(w.ctx);
    // Late, but it still counts as five minutes.
    expect(await w.call(id)).toMatchObject({ status: 'ended', durationSeconds: 300 });
  });
});

it('forgets a device whose token is gone', async () => {
  w.gone.add(`ann-${DEVICE}`);
  await ring();
  expect((await w.r.device('ann', DEVICE).get()).exists).toBe(false);
  expect((await w.r.user('ann').get()).data()?.hasDevice).toBe(false);
  expect((await w.r.user('bob').get()).data()?.hasDevice).toBe(true);
});

describe('with LiveKit', () => {
  const event = (type: string, uid: string, callId: string, track?: number) =>
    ({
      event: type,
      room: { name: callId },
      participant: { identity: uid, sid: 'PA_old' },
      track: track === undefined ? undefined : { type: track },
    }) as unknown as WebhookEvent;
  const make = (stillThere = false) => ({
    ...w.ctx,
    rooms: { ...w.ctx.rooms, kind: 'livekit' as const, isStillThere: async () => stillThere },
  });
  const answered = async () => {
    const id = await ring();
    await answer(id, 'ann');
    await answer(id, 'bob');
    return id;
  };

  it('only the webhook decides who is connected', async () => {
    const ctx = make();
    const id = await answered();
    for (const u of ['ann', 'bob']) expect(await markConnected(ctx, u, { callId: id })).toEqual({ ok: true });
    await expectError(markConnected(ctx, 'eve', { callId: id }), 'notFound');
    expect((await w.call(id)).status).toBe('connecting');
    await handleWebhook(ctx, event('track_published', 'ann', id, TrackType.VIDEO));
    await handleWebhook(ctx, event('participant_joined', 'ann', id));
    await handleWebhook(ctx, event('track_published', 'eve', id, TrackType.AUDIO));
    expect((await w.part(id, 'ann')).connectedAt).toBeNull();
    await handleWebhook(ctx, event('track_published', 'ann', id, TrackType.AUDIO));
    await handleWebhook(ctx, event('track_published', 'bob', id, TrackType.AUDIO));
    await handleWebhook(ctx, event('track_published', 'bob', id, TrackType.AUDIO));
    expect((await w.call(id)).status).toBe('active');
  });

  it('gives someone who drops 15 seconds to come back', async () => {
    const ctx = make();
    const id = await answered();
    for (const u of ['ann', 'bob'])
      await handleWebhook(ctx, event('track_published', u, id, TrackType.AUDIO));
    wait(90_000);
    await handleWebhook(ctx, event('participant_left', 'ann', id));
    wait(5000);
    await handleWebhook(ctx, event('track_published', 'ann', id, TrackType.AUDIO));
    wait(T.dropGraceMs);
    await tickCall(ctx, id);
    expect((await w.call(id)).status).toBe('active');
    await handleWebhook(make(true), event('participant_left', 'ann', id)); // The old connection's late goodbye.
    expect((await w.part(id, 'ann')).leftAt).toBeNull();
    await handleWebhook(ctx, event('participant_left', 'ann', id));
    wait(T.dropGraceMs);
    await tickCall(ctx, id);
    expect(await w.call(id)).toMatchObject({ status: 'ended', durationSeconds: 110 });
  });

  it('checks a late "they are here" before believing it', async () => {
    const ctx = make();
    const id = await answered();
    for (const u of ['ann', 'bob'])
      await handleWebhook(ctx, event('track_published', u, id, TrackType.AUDIO));
    const late = { ...event('track_published', 'ann', id, TrackType.AUDIO), createdAt: BigInt(Math.floor(w.clock.now / 1000)) };
    wait(30_000);
    await handleWebhook(ctx, event('participant_left', 'ann', id));
    await handleWebhook(ctx, late as unknown as WebhookEvent);
    expect((await w.part(id, 'ann')).leftAt).not.toBeNull();
    await handleWebhook(make(true), late as unknown as WebhookEvent);
    expect((await w.part(id, 'ann')).leftAt).toBeNull();
  });

  it('closes the room again if someone turns up after the end', async () => {
    const id = await answered();
    await hangUp(w.ctx, 'ann', { callId: id });
    w.closed.length = 0;
    await handleWebhook(make(), event('participant_left', 'ann', id));
    await handleWebhook(make(), event('track_published', 'bob', id, TrackType.AUDIO));
    expect(w.closed).toEqual([id]);
    await handleWebhook(make(), event('track_published', 'bob', 'not-a-call', TrackType.AUDIO));
  });
});
