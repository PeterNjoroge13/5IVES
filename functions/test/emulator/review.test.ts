import { REAL_TIMING as T } from '@app/shared';
import { TrackType, type WebhookEvent } from 'livekit-server-sdk';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { answerCall, currentCallId, tickCall, voteExtend } from '../../src/core/calls';
import { registerDevice, setPaused } from '../../src/core/people';
import { closeReviewAccounts, openReviewAccounts } from '../../src/core/review';
import { dispatchDue, planAll, startCallback } from '../../src/core/rings';
import { handleWebhook } from '../../src/services/webhook';
import { DEVICE, makeWorld, type World } from './world';

const w: World = makeWorld('review');
const livekit = { ...w.ctx, rooms: { ...w.ctx.rooms, kind: 'livekit' as const } };
afterAll(() => w.close());
let me: string;
let other: string;
let practice: string;
beforeEach(async () => {
  await closeReviewAccounts(w.ctx);
  await w.clear();
  const { logins } = await openReviewAccounts(w.ctx, 30, 'example.com');
  [me, other] = (await Promise.all(logins.map(async (l) => (await w.auth.getUserByEmail(l.email)).uid))) as [string, string];
  practice = me.replace('review-', 'practice-');
});
const signIn = (uid: string) =>
  registerDevice(w.ctx, uid, { deviceId: DEVICE, platform: 'ios', pushKind: 'apnsVoip', pushToken: `token-of-${uid}`, alertToken: null });
const inTwoMinutes = async () => {
  w.clock.now += 2 * 60_000;
  await dispatchDue(w.ctx);
};
const heard = (uid: string, id: string) =>
  handleWebhook(livekit, { event: 'track_published', room: { name: id }, participant: { identity: uid, sid: 'PA' }, track: { type: TrackType.AUDIO } } as unknown as WebhookEvent);

describe('a reviewer', () => {
  it('gets the whole daily call soon after signing in, with someone who picks up', async () => {
    await signIn(me);
    expect(await currentCallId(w.ctx, me)).toBeNull();
    await inTwoMinutes();
    const id = (await currentCallId(w.ctx, me)) as string;
    expect(await w.call(id)).toMatchObject({ kind: 'daily', status: 'ringing' });
    expect(w.pushes('incomingCall').map((p) => p.uid)).toEqual([me]);
    await answerCall(livekit, me, { callId: id, deviceId: DEVICE });
    expect((await w.call(id)).status).toBe('connecting');
    await heard(me, id);
    expect((await w.call(id)).status).toBe('active');
    w.clock.now += T.callMs - T.promptMs + 1000;
    await voteExtend(livekit, me, { callId: id });
    expect((await w.call(id)).extended).toBe(true);
  });

  it('still gets one ring a day at most, and none while on a break', async () => {
    await signIn(me);
    await inTwoMinutes();
    const id = (await currentCallId(w.ctx, me)) as string;
    w.clock.now += T.ringMs + 1000;
    await tickCall(w.ctx, id);
    await signIn(me);
    await inTwoMinutes();
    expect(await w.count('scheduledRings')).toBe(1);
    expect(await currentCallId(w.ctx, me)).toBeNull();

    await setPaused(w.ctx, other, { pause: 'indefinite' });
    await signIn(other);
    await inTwoMinutes();
    expect(await currentCallId(w.ctx, other)).toBeNull();
  });

  it('can call the practice friend at any time, and the other sign-in for real sound', async () => {
    await signIn(me);
    await signIn(other);
    const practiceCall = await startCallback(w.ctx, me, { friendUid: practice, deviceId: DEVICE });
    expect((await w.call(practiceCall.callId)).status).toBe('connecting');
    const real = await startCallback(w.ctx, other, { friendUid: me, deviceId: DEVICE }).catch((e: { code: string }) => e.code);
    expect(real).toBe('unreachable'); // Already on a call, like anyone else.
  });

  it('is left alone by the planner, and everyone else is planned as usual', async () => {
    await w.addUser('ann');
    await w.addUser('bob');
    await w.befriend('ann', 'bob');
    await w.befriend('ann', me);
    await signIn(me);
    await planAll(w.ctx);
    await planAll(w.ctx);
    const rings = (await w.db.collection('scheduledRings').get()).docs.map((d) => (d.get('members') as string[]).join());
    expect(rings.sort()).toEqual(['ann,bob', [me, practice].sort().join()].sort());
  });

  it('leaves nothing behind when the accounts are closed', async () => {
    await signIn(me);
    expect(await closeReviewAccounts(w.ctx)).toBe(4);
    expect(await w.count('users')).toBe(0);
    await expect(w.auth.getUser(me)).rejects.toMatchObject({ code: 'auth/user-not-found' });
  });
});
