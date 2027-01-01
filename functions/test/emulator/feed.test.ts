import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { pairId, sortPair, STARTERS, type CallDoc } from '@app/shared';
import { deleteAccount } from '../../src/core/account';
import { hangUp } from '../../src/core/calls';
import { getFeed } from '../../src/core/feed';
import { blockUser, removeFriend } from '../../src/core/friends';
import { setInFeed } from '../../src/core/people';
import { nextStarter } from '../../src/core/starters';
import { expectError, makeWorld, START } from './world';

const w = makeWorld('feed');
afterAll(w.close);
const DAY = 86_400_000;
const talked = (a: string, b: string, endedAt: number, o: Partial<CallDoc> = {}) =>
  w.r.call(`${pairId(a, b)}-${endedAt}`).set({
    members: sortPair(a, b), kind: 'daily', status: 'ended', startedBy: null, ringingAt: endedAt - 310_000, ringExpiresAt: endedAt - 280_000,
    connectDeadline: null, connectedAt: endedAt - 300_000, promptAt: null, endsAt: endedAt, warnAt: null, endedAt, extended: false, roomName: 'r',
    durationSeconds: 300, counted: true, outcome: 'talked', gapDays: null, streakAfter: 2, ...o,
  });
const pairsSeen = async (uid: string) => (await getFeed(w.ctx, uid)).days.flatMap((d) => d.items.map((i) => `${i.a}+${i.b}`)).sort();
beforeEach(async () => {
  await w.clear();
  for (const u of ['me', 'ann', 'bob', 'cat']) await w.addUser(u);
  await w.befriend('me', 'ann');
  await w.befriend('me', 'bob');
  await w.befriend('ann', 'bob');
  await w.befriend('ann', 'cat');
  await talked('ann', 'bob', START - DAY);
  await talked('ann', 'cat', START - 2 * DAY);
  await talked('me', 'bob', START - 60_000);
});

describe('the feed', () => {
  it('shows what friends did, without names for strangers, and not before tomorrow', async () => {
    expect(await pairsSeen('me')).toEqual(['ann+bob', 'ann+null']);
    expect(JSON.stringify(await getFeed(w.ctx, 'me'))).not.toContain('cat');
    w.clock.now += DAY;
    expect(await pairsSeen('me')).toContain('me+bob');
  });
  it('is empty for someone with no friends', async () => {
    await w.addUser('dan');
    expect(await getFeed(w.ctx, 'dan')).toEqual({ on: true, days: [], time: [], streaks: [] });
  });
  it('leaving works both ways, for past calls too, and coming back undoes it', async () => {
    await setInFeed(w.ctx, 'bob', { on: false });
    expect(await pairsSeen('me')).toEqual(['ann+null']);
    expect((await getFeed(w.ctx, 'me')).time.map((t) => t.uid)).toEqual(['ann']);
    expect(await getFeed(w.ctx, 'bob')).toEqual({ on: false, days: [], time: [], streaks: [] });
    await setInFeed(w.ctx, 'bob', { on: true });
    expect(await pairsSeen('me')).toContain('ann+bob');
  });
  it('follows unfriending, blocking and deleting at once', async () => {
    await blockUser(w.ctx, 'me', { friendUid: 'bob' });
    expect(await pairsSeen('me')).toEqual(['ann+null', 'ann+null']);
    await removeFriend(w.ctx, 'ann', { friendUid: 'bob' });
    expect(await pairsSeen('me')).toEqual(['ann+null']);
    await w.auth.createUser({ uid: 'cat' }).catch(() => undefined);
    await deleteAccount(w.ctx, 'cat');
    expect(await pairsSeen('me')).toEqual([]);
  });
  it('can only be asked for so often', async () => {
    for (let i = 0; i < 60; i++) await getFeed(w.ctx, 'cat');
    await expectError(getFeed(w.ctx, 'cat'), 'slowDown');
  }, 30_000);
});

describe('conversation starters', () => {
  const live = { status: 'active', endedAt: null, counted: false, outcome: null, endsAt: START + 200_000 } as const;
  const ID = `ann_bob-${START}`;
  const seen = async (u: string) => (await w.r.user(u).get()).data()?.startersSeen ?? [];
  const starter = async () => (await w.call(ID)).starter;
  it('puts the same one on both phones, and is new to both each time', async () => {
    await talked('ann', 'bob', START, live);
    await w.r.user('bob').update({ startersSeen: STARTERS.map((_, n) => n).filter((n) => n > 4) });
    await nextStarter(w.ctx, 'ann', { callId: ID, after: null });
    const first = (await starter()) as number;
    expect(first).toBeLessThanOrEqual(4);
    expect(await seen('ann')).toEqual([first]);
    expect(await seen('bob')).toContain(first);
    await nextStarter(w.ctx, 'bob', { callId: ID, after: first });
    expect(await starter()).not.toBe(first);
  });
  it('two taps at once change it once', async () => {
    await talked('ann', 'bob', START, live);
    await Promise.all(['ann', 'bob'].map((u) => nextStarter(w.ctx, u, { callId: ID, after: null })));
    expect(await seen('ann')).toEqual([await starter()]);
    expect(await seen('bob')).toEqual([await starter()]);
  });
  it('is only for the two people on a call that is going on', async () => {
    await talked('ann', 'bob', START, live);
    await expectError(nextStarter(w.ctx, 'cat', { callId: ID, after: null }), 'notFound');
    await nextStarter(w.ctx, 'ann', { callId: ID, after: null });
    await hangUp(w.ctx, 'ann', { callId: ID });
    const last = await starter();
    await nextStarter(w.ctx, 'ann', { callId: ID, after: last ?? null });
    expect(await starter()).toBe(last);
  });
});
