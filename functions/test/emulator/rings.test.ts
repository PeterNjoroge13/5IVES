import { everyDay, LIMITS, localDate, REAL_TIMING as T, type UserDoc } from '@app/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { answerCall, declineCall, hangUp, markConnected, tickCall } from '../../src/core/calls';
import { blockUser, removeFriend } from '../../src/core/friends';
import { setPaused, skipToday } from '../../src/core/people';
import { dispatchDue, planAll, saveRing, startCallback, tryFallback } from '../../src/core/rings';
import type { DailySlotDoc, ScheduledRingDoc } from '@app/shared';
import { DEVICE, expectError, makeWorld, START, type World } from './world';

const w: World = makeWorld('rings');
afterAll(w.close);
beforeEach(w.clear);

const DATE = '2027-01-13';
const DUE = START + 30 * 60_000;
const rings = async () =>
  (await w.db.collection('scheduledRings').get()).docs.map((d) => ({
    id: d.id,
    ...(d.data() as ScheduledRingDoc),
  }));
const slots = async () =>
  (await w.db.collection('dailySlots').get()).docs.map((d) => d.data() as DailySlotDoc);
const plan = (a: string, b: string, at = DUE) =>
  saveRing(w.ctx, { members: [a, b], localDates: [DATE, DATE], scheduledFor: at });
const pair = async (a = 'ann', b = 'bob', o: Partial<UserDoc> = {}) => {
  await w.addUser(a, o);
  await w.addUser(b, o);
  await w.befriend(a, b);
};
/** Plans a ring and makes it go out. Returns the call's ID. */
const ringNow = async (a = 'ann', b = 'bob'): Promise<string> => {
  await plan(a, b, w.clock.now);
  await dispatchDue(w.ctx);
  const id = (await rings()).find((r) => r.members.includes(a) && r.members.includes(b))?.id as string;
  expect((await w.call(id)).status).toBe('ringing');
  return id;
};
const missed = async (id: string) => {
  w.clock.now += T.ringMs;
  await tickCall(w.ctx, id);
};

describe('saving plans', () => {
  it('plans once, however often and however many at a time it runs', async () => {
    await pair('ann', 'bob', { availability: everyDay('18:00', '21:00') });
    await pair('cat', 'dan', { availability: everyDay('18:00', '21:00') });
    await Promise.all([planAll(w.ctx), planAll(w.ctx), planAll(w.ctx)]);
    await planAll(w.ctx);
    const planned = (await rings()).filter((r) => r.localDates[0] === DATE);
    expect(planned).toHaveLength(2);
    const perDay = (await slots()).map((s) => `${s.uid} ${s.localDate}`);
    expect(new Set(perDay).size).toBe(perDay.length);
    for (const r of await rings()) {
      expect(r.id).toMatch(/^[0-9a-f]{40}$/);
      expect(r.id).not.toContain('ann');
    }
  });

  it('saves the ring and both slots together', async () => {
    await pair();
    expect(await plan('bob', 'ann')).toBe(true);
    expect(await plan('ann', 'bob')).toBe(false);
    expect(await rings()).toHaveLength(1);
    expect((await slots()).map((s) => [s.uid, s.status])).toEqual([
      ['ann', 'planned'],
      ['bob', 'planned'],
    ]);
  });

  it('never gives someone a second ring that day, or one within six hours', async () => {
    await pair();
    await w.addUser('cat');
    await w.befriend('ann', 'cat');
    await plan('ann', 'bob', Date.UTC(2027, 0, 13, 23, 50));
    expect(await plan('ann', 'cat')).toBe(false);
    const justAfterMidnight = {
      members: ['ann', 'cat'] as [string, string],
      localDates: ['2027-01-14', '2027-01-14'] as [string, string],
    };
    expect(await saveRing(w.ctx, { ...justAfterMidnight, scheduledFor: Date.UTC(2027, 0, 14, 0, 10) })).toBe(
      false,
    );
    expect(await saveRing(w.ctx, { ...justAfterMidnight, scheduledFor: Date.UTC(2027, 0, 14, 12, 0) })).toBe(
      true,
    );
  });

  it('lets go of plans that stopped fitting, so the friend can be matched again', async () => {
    await pair();
    await plan('ann', 'bob');
    await w.addUser('cat');
    await w.befriend('bob', 'cat');
    const quiet = await skipToday(w.ctx, 'ann', { skip: true });
    expect((await rings())[0]?.status).toBe('planned'); // Nothing happens right away.
    await planAll(w.ctx);
    const today = (await slots()).filter((s) => s.localDate === DATE);
    expect(today.map((s) => s.uid)).not.toContain('ann');
    // Someone with nothing planned gets the very same answer.
    expect(await skipToday(w.ctx, 'cat', { skip: true })).toEqual(quiet);
    expect(await setPaused(w.ctx, 'ann', { pause: 'week' })).toEqual(
      await setPaused(w.ctx, 'cat', { pause: 'week' }),
    );
  });

  it('can plan the same pair again after calling it off', async () => {
    await pair();
    await plan('ann', 'bob');
    await skipToday(w.ctx, 'ann', { skip: true });
    w.clock.now = DUE;
    await dispatchDue(w.ctx);
    expect((await rings())[0]?.status).toBe('cancelled');
    expect(await slots()).toEqual([]);
    expect(await plan('ann', 'bob', DUE + 3_600_000)).toBe(true);
    expect(await rings()).toHaveLength(1);
  });
});

describe('ringing on time', () => {
  it('turns a due ring into a call for both', async () => {
    await pair();
    await plan('ann', 'bob');
    await dispatchDue(w.ctx);
    expect(await w.count('calls')).toBe(0);
    w.clock.now = DUE + 20_000;
    await Promise.all([dispatchDue(w.ctx), dispatchDue(w.ctx)]);
    const [ring] = await rings();
    expect(ring?.status).toBe('rung');
    expect(await w.count('calls')).toBe(1);
    expect(await w.call(ring?.id as string)).toMatchObject({
      kind: 'daily',
      status: 'ringing',
      ringExpiresAt: w.clock.now + T.ringMs,
    });
    expect((await slots()).map((s) => s.status)).toEqual(['rung', 'rung']);
    expect(w.pushes('incomingCall')).toHaveLength(2);
  });

  const changes: [string, () => Promise<unknown>][] = [
    ['no longer friends', () => w.r.friendship('ann', 'bob').delete()],
    ['back to a pending request', () => w.r.friendship('ann', 'bob').update({ status: 'pending' })],
    [
      'a block by the first',
      () => w.r.block('ann', 'bob').set({ blocker: 'ann', blocked: 'bob', createdAt: 0 }),
    ],
    [
      'a block by the second',
      () => w.r.block('bob', 'ann').set({ blocker: 'bob', blocked: 'ann', createdAt: 0 }),
    ],
    ['"never"', () => w.prefer('bob', 'ann', 'never')],
    ['a pause', () => setPaused(w.ctx, 'bob', { pause: 'day' })],
    ['"Not today"', () => skipToday(w.ctx, 'ann', { skip: true })],
    ['new hours', () => w.r.user('ann').update({ availability: everyDay('05:00', '06:00') })],
    ['a move to another date', () => w.r.user('ann').update({ timeZone: 'Pacific/Kiritimati' })],
    ['no device left', () => w.r.user('bob').update({ hasDevice: false })],
    ['no account', () => w.r.user('bob').delete()],
    [
      'another call',
      async () => {
        await w.addUser('cat');
        await w.befriend('bob', 'cat');
        w.clock.now = DUE - 10_000;
        await startCallback(w.ctx, 'cat', { friendUid: 'bob', deviceId: DEVICE });
      },
    ],
    ['being over five minutes late', async () => void (w.clock.now = DUE + LIMITS.maxLateMs + 1)],
  ];
  it.each(changes)('is called off quietly after %s', async (_, change) => {
    await pair();
    await plan('ann', 'bob');
    await change();
    w.clock.now = Math.max(w.clock.now, DUE);
    w.sent.length = 0;
    await dispatchDue(w.ctx);
    expect((await rings())[0]?.status).toBe('cancelled');
    expect(await slots()).toEqual([]);
    expect((await w.db.collection('calls').where('kind', '==', 'daily').get()).size).toBe(0);
    expect(w.sent).toEqual([]);
  });

  it('one broken ring does not stop the others', async () => {
    await pair();
    await plan('ann', 'bob');
    await w.db.doc('scheduledRings/0000').set({ status: 'planned', scheduledFor: START });
    w.clock.now = DUE;
    await dispatchDue(w.ctx);
    expect(await w.count('calls')).toBe(1);
  });

  it('is not stopped by a leftover from a finished call', async () => {
    await pair();
    await w.r.myCall('ann').set({ callId: 'long-gone', phase: 'answered', deviceId: null, updatedAt: 0 });
    await ringNow();
  });
});

describe('parting ways', () => {
  it.each([
    ['removing', removeFriend],
    ['blocking', blockUser],
  ] as const)('%s calls off the planned ring', async (_, part) => {
    await pair();
    await plan('ann', 'bob');
    await w.prefer('ann', 'bob', 'more');
    await w.prefer('bob', 'ann', 'less');
    await part(w.ctx, 'ann', { friendUid: 'bob' });
    expect((await rings())[0]?.status).toBe('cancelled');
    expect(await slots()).toEqual([]);
    expect(await w.count('friendships')).toBe(0);
    expect((await w.db.collectionGroup('friends').get()).size).toBe(0);
  });
  it('ends the call they are on', async () => {
    await pair();
    const id = await ringNow();
    for (const u of ['ann', 'bob']) await answerCall(w.ctx, u, { callId: id, deviceId: DEVICE });
    for (const u of ['ann', 'bob']) await markConnected(w.ctx, u, { callId: id });
    await blockUser(w.ctx, 'ann', { friendUid: 'bob' });
    expect((await w.call(id)).status).toBe('ended');
    expect(await w.count('pairStats')).toBe(0);
  });
});

describe('try someone else', () => {
  const setup = async () => {
    await pair();
    await w.addUser('cat');
    await w.befriend('ann', 'cat');
    const id = await ringNow();
    await answerCall(w.ctx, 'ann', { callId: id, deviceId: DEVICE });
    return id;
  };
  const go = (callId: string, uid = 'ann') => tryFallback(w.ctx, uid, { callId, deviceId: DEVICE });

  it('rings one other friend, once a day', async () => {
    const id = await setup();
    await expectError(go(id), 'tooLate'); // It's still ringing.
    await missed(id);
    w.sent.length = 0;
    const ticket = await go(id);
    expect(await w.call(ticket.callId)).toMatchObject({
      kind: 'fallback',
      startedBy: 'ann',
      members: ['ann', 'cat'],
      status: 'ringing',
    });
    expect(w.pushes('incomingCall').map((p) => p.uid)).toEqual(['cat']);
    expect((await w.r.slot('cat', DATE).get()).data()).toMatchObject({
      status: 'rung',
      ringId: ticket.callId,
    });
    await answerCall(w.ctx, 'cat', { callId: ticket.callId, deviceId: DEVICE });
    expect((await w.call(ticket.callId)).status).toBe('connecting');
    await hangUp(w.ctx, 'cat', { callId: ticket.callId });
    await expectError(go(id), 'fallbackUsed');
    await expectError(go(ticket.callId), 'tooLate'); // Not from a fallback.
  });

  it('two devices pressing at once start one call', async () => {
    const id = await setup();
    await w.addUser('dan');
    await w.befriend('ann', 'dan');
    await missed(id);
    const results = await Promise.allSettled([go(id), go(id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await w.db.collection('calls').where('kind', '==', 'fallback').get()).size).toBe(1);
  });

  it('is only for the one who answered', async () => {
    const id = await setup();
    await missed(id);
    await expectError(go(id, 'bob'), 'tooLate');
    await expectError(go(id, 'cat'), 'notFound');
  });

  it("takes over a friend's planned ring and frees the third person", async () => {
    const id = await setup();
    await w.addUser('dan');
    await w.befriend('cat', 'dan');
    await plan('cat', 'dan', START + 2 * 3_600_000);
    await missed(id);
    const ticket = await go(id);
    expect((await w.call(ticket.callId)).members).toEqual(['ann', 'cat']);
    expect((await rings()).find((r) => r.members.includes('dan'))?.status).toBe('cancelled');
    expect((await w.r.slot('dan', DATE).get()).exists).toBe(false);
    expect((await w.r.slot('cat', DATE).get()).data()).toMatchObject({
      status: 'rung',
      ringId: ticket.callId,
    });
  });

  const unavailable: [string, () => Promise<unknown>][] = [
    [
      'already rung today',
      () =>
        w.r
          .slot('cat', DATE)
          .set({
            uid: 'cat',
            localDate: DATE,
            ringId: 'x',
            scheduledFor: START - 9 * 3_600_000,
            status: 'rung',
            fallbackUsed: false,
          }),
    ],
    [
      'rung late last night',
      () =>
        w.r
          .slot('cat', '2027-01-12')
          .set({
            uid: 'cat',
            localDate: '2027-01-12',
            ringId: 'x',
            scheduledFor: START - 3_600_000,
            status: 'rung',
            fallbackUsed: false,
          }),
    ],
    ['outside their hours', () => w.r.user('cat').update({ availability: everyDay('05:00', '06:00') })],
    ['paused', () => setPaused(w.ctx, 'cat', { pause: 'day' })],
    ['set to never by me', () => w.prefer('ann', 'cat', 'never')],
    ['set to never by them', () => w.prefer('cat', 'ann', 'never')],
    ['without a device', () => w.r.user('cat').update({ hasDevice: false })],
    ['only a pending friend', () => w.r.friendship('ann', 'cat').update({ status: 'pending' })],
  ];
  it.each(unavailable)('skips a friend who is %s, and the try is not used up', async (_, change) => {
    const id = await setup();
    await change();
    await missed(id);
    await expectError(go(id), 'nobodyFree');
    expect((await w.r.slot('ann', DATE).get()).data()?.fallbackUsed).toBe(false);
  });
});

describe('call now', () => {
  const go = (uid = 'ann', friendUid = 'bob') => startCallback(w.ctx, uid, { friendUid, deviceId: DEVICE });

  it('rings only the friend, and the starter has already answered', async () => {
    await pair();
    const { callId } = await go();
    expect(w.pushes('incomingCall').map((p) => p.uid)).toEqual(['bob']);
    expect((await w.r.myCall('ann').get()).data()).toMatchObject({
      callId,
      phase: 'answered',
      deviceId: DEVICE,
    });
    expect(await w.count('dailySlots')).toBe(0); // It doesn't use up anyone's daily ring.
    await answerCall(w.ctx, 'bob', { callId, deviceId: DEVICE });
    expect((await w.call(callId)).status).toBe('connecting');
  });

  it('says exactly the same thing whatever the reason', async () => {
    await pair();
    await w.addUser('cat');
    const reasons: (() => Promise<unknown>)[] = [
      () => setPaused(w.ctx, 'bob', { pause: 'day' }),
      () => skipToday(w.ctx, 'bob', { skip: true }),
      () => w.r.user('bob').update({ availability: everyDay('05:00', '06:00') }),
      () => w.r.user('bob').update({ hasDevice: false }),
      () => w.prefer('bob', 'ann', 'never'),
      () => w.r.block('bob', 'ann').set({ blocker: 'bob', blocked: 'ann', createdAt: 0 }),
      () => w.r.friendship('ann', 'bob').delete(),
      () => w.r.friendship('ann', 'bob').update({ status: 'pending' }),
      async () => {
        await w.befriend('bob', 'cat');
        await go('cat', 'bob');
      },
    ];
    const words = new Set<string>();
    for (const reason of reasons) {
      await w.clear();
      await pair();
      await w.addUser('cat');
      await reason();
      words.add(await expectError(go(), 'unreachable'));
    }
    words.add(await expectError(go('ann', 'nobody-at-all'), 'unreachable'));
    words.add(await expectError(go('ann', 'ann'), 'unreachable'));
    expect(words.size).toBe(1);
  });

  it('looks the same after a decline as after no answer', async () => {
    const seen = [];
    for (const declines of [true, false]) {
      await w.clear();
      await pair();
      const id = await ringNow();
      if (declines) await declineCall(w.ctx, 'bob', { callId: id });
      const during = await expectError(go(), 'busy');
      await missed(id);
      seen.push([during, (await go()).callId.length]);
    }
    expect(seen[0]).toEqual(seen[1]);
  });

  it('is limited per pair and per day', async () => {
    await pair();
    const end = async (callId: string) => {
      w.clock.now += T.ringMs;
      await tickCall(w.ctx, callId);
    };
    await end((await go()).callId);
    await expectError(go(), 'slowDown');
    for (let i = 0; i < 4; i++) {
      w.clock.now += 10 * 60_000;
      await end((await go()).callId);
    }
    w.clock.now += 10 * 60_000;
    await expectError(go(), 'slowDown');
    w.clock.now += 24 * 3_600_000;
    await go();
  });

  it('tells you when you are the one on a call', async () => {
    await pair();
    await w.addUser('cat');
    await w.befriend('ann', 'cat');
    await go();
    await expectError(go('ann', 'cat'), 'busy');
  });
});

it("uses each person's own date", async () => {
  await w.addUser('ann', { timeZone: 'America/New_York' });
  await w.addUser('bob', { timeZone: 'Asia/Tokyo' });
  await w.befriend('ann', 'bob');
  await planAll(w.ctx);
  const all = await rings();
  expect(all.length).toBeGreaterThan(0);
  for (const r of all) {
    expect(r.localDates).toEqual([
      localDate(r.scheduledFor, 'America/New_York'),
      localDate(r.scheduledFor, 'Asia/Tokyo'),
    ]);
    expect(r.localDates[0]).not.toBe(undefined);
  }
});
