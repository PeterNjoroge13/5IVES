import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FAST_TIMING, otherMember, REAL_TIMING, type CallDoc, type FriendshipDoc } from '@app/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { demoPeople } from '../../../scripts/demo-people.mjs';
import { answerCall, sweepCalls, timingOf } from '../../src/core/calls';
import { devFillHistory, devRingMe, devShowRecap, devTick, localTiming } from '../../src/dev/dev';
import { stepDemoFriends } from '../../src/dev/demoFriends';
import { pastCalls } from '../../src/dev/history';
import { seedDemo } from '../../src/dev/seed';
import { DEVICE, everything, expectError, makeWorld, START, type World } from './world';

const w: World = makeWorld('dev', { isLocal: true });
w.ctx.timing = () => localTiming(w.ctx);
afterAll(w.close);
beforeEach(w.clear);

describe('the demo data', () => {
  it('adds up, and looks the same after a second run', async () => {
    await seedDemo(w.db, w.auth, demoPeople, START);
    const first = await everything(w);
    await seedDemo(w.db, w.auth, demoPeople, START);
    expect((await everything(w)).map((d) => [d.path, d.data])).toEqual(first.map((d) => [d.path, d.data]));

    const friendships = (await w.db.collection('friendships').get()).docs.map(
      (d) => d.data() as FriendshipDoc,
    );
    const calls = (await w.db.collection('calls').get()).docs.map((d) => d.data() as CallDoc);
    expect(friendships.filter((f) => f.status === 'pending')).toHaveLength(1);
    for (const f of friendships.filter((x) => x.status === 'accepted')) {
      const mine = calls.filter((c) => c.members.join() === f.members.join());
      expect(mine.length).toBeGreaterThan(3);
      expect(f.totalCalls).toBe(mine.length);
      expect(f.totalSeconds).toBe(mine.reduce((s, c) => s + c.durationSeconds, 0));
      expect(f.lastTalkedAt).toBe(Math.max(...mine.map((c) => c.endedAt as number)));
      expect(f.weekStreak).toBeGreaterThan(0);
    }
    const main = demoPeople[0]?.uid as string;
    expect((await w.r.recap(main, '2026-12').get()).data()?.totalCalls).toBeGreaterThan(3);
    expect((await w.auth.getUserByEmail('maya@demo.test')).uid).toBe(main);
  });

  it('refuses to touch anything but the emulators', () => {
    const script = fileURLToPath(new URL('../../../scripts/seed.mjs', import.meta.url));
    const env = { PATH: process.env.PATH };
    expect(spawnSync(process.execPath, [script], { env }).status).toBe(1);
    const real = { ...process.env, GCLOUD_PROJECT: 'my-real-project' };
    expect(spawnSync(process.execPath, [script], { env: real }).status).toBe(1);
  });

  it('past calls never reach into the future', () => {
    const past = pastCalls(
      { uid: 'a', timeZone: 'UTC' },
      { uid: 'b', timeZone: 'UTC' },
      { days: 60, everyDays: 1, quietDays: 0 },
      START,
    );
    for (const c of past.calls) expect(c.doc.endedAt).toBeLessThan(START);
  });
});

describe('the developer panel', () => {
  const setup = async () => {
    await w.addUser('ann');
    await w.addUser('zoe', { demo: true, hasDevice: false });
    await w.befriend('ann', 'zoe');
  };
  const step = async (ms: number) => {
    w.clock.now += ms;
    await stepDemoFriends(w.ctx);
    await sweepCalls(w.ctx);
  };

  it('rings now, whatever the hours, and a demo friend talks and extends', async () => {
    await setup();
    await w.r
      .user('ann')
      .update({ availability: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] } });
    const { callId } = await devRingMe(w.ctx, 'ann', { fast: true, friend: 'answersAndExtends' });
    expect(await timingOf(w.ctx, callId)).toEqual(FAST_TIMING);
    await answerCall(w.ctx, 'ann', { callId, deviceId: DEVICE });
    await step(1000);
    expect((await w.call(callId)).status).toBe('ringing');
    await step(1000);
    expect((await w.call(callId)).status).toBe('connecting');
    await step(500);
    const { markConnected, voteExtend, hangUp } = await import('../../src/core/calls');
    await markConnected(w.ctx, 'ann', { callId });
    w.clock.now = ((await w.call(callId)).promptAt as number) + 1;
    await voteExtend(w.ctx, 'ann', { callId });
    await step(2000);
    expect(await w.call(callId)).toMatchObject({ status: 'active', extended: true });
    await hangUp(w.ctx, 'ann', { callId });
    await step(0);
    expect(await w.count('devFriends')).toBe(0);
    // It can be pressed again and again.
    await devRingMe(w.ctx, 'ann', { fast: false, friend: 'none' });
    await expectError(devRingMe(w.ctx, 'ann', { fast: true, friend: 'none' }), 'busy');
  });

  it('a demo friend can decline, and it looks like every other miss', async () => {
    await setup();
    const { callId } = await devRingMe(w.ctx, 'ann', { fast: true, friend: 'declines' });
    await step(2000);
    expect((await w.part(callId, 'zoe')).declinedAt).not.toBeNull();
    expect((await w.call(callId)).status).toBe('ringing');
    await step(FAST_TIMING.ringMs);
    expect((await w.call(callId)).status).toBe('missed');
  });

  it('remembers the speed for later calls, but a running call keeps its own', async () => {
    await setup();
    const slow = await devRingMe(w.ctx, 'ann', { fast: false, friend: 'none' });
    await w.db.doc('devSettings/timing').set({ fast: true });
    expect(await timingOf(w.ctx, slow.callId)).toEqual(REAL_TIMING);
    expect(await w.ctx.timing()).toEqual(FAST_TIMING);
  });

  it('fills in history, shows a recap, and says so when there are no friends', async () => {
    await w.addUser('ann');
    await expectError(devRingMe(w.ctx, 'ann', { fast: true, friend: 'none' }), 'unreachable');
    await expectError(devShowRecap(w.ctx, 'ann'), 'notFound');
    await setup();
    expect(await devShowRecap(w.ctx, 'ann')).toEqual({ ok: true, month: '2026-12' });
    const calls = await w.count('calls');
    await devFillHistory(w.ctx, 'ann');
    expect(await w.count('calls')).toBe(calls);
    const f = (await w.r.friendship('ann', 'zoe').get()).data() as FriendshipDoc;
    expect(f.totalCalls).toBe(calls);
    expect(otherMember(f.members, 'ann')).toBe('zoe');
  });

  it('one tick plans ahead for everyone', async () => {
    await setup();
    await devTick(w.ctx);
    expect(await w.count('scheduledRings')).toBeGreaterThan(0);
  });
});
