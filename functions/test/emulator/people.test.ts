import { DELETED_NAME, DELETED_UID, everyDay, LIMITS, REAL_TIMING as T, type RecapDoc } from '@app/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteAccount } from '../../src/core/account';
import { answerCall, markConnected, tickCall } from '../../src/core/calls';
import {
  blockUser,
  createInvite,
  listBlocked,
  previewInvite,
  redeemInvite,
  reportUser,
  respondToFriendRequest,
  setFriendFrequency,
  unblockUser,
} from '../../src/core/friends';
import {
  completeOnboarding,
  getSharedHours,
  registerDevice,
  setPaused,
  skipToday,
  unregisterDevice,
  updateProfile,
} from '../../src/core/people';
import { makeRecaps } from '../../src/core/recaps';
import { dispatchDue, planAll, saveRing, startCallback } from '../../src/core/rings';
import { ALWAYS, DEVICE, everything, expectError, makeWorld, START, type World } from './world';

const w: World = makeWorld('people');
afterAll(w.close);
beforeEach(w.clear);
const DAY = 86_400_000;

describe('setting up', () => {
  const input = {
    displayName: 'Ann',
    photoURL: null,
    timeZone: 'Africa/Nairobi',
    availability: ALWAYS,
    isAdultConfirmed: true as const,
  };

  it('creates the account once and keeps what was there', async () => {
    const { uid } = await w.auth.createUser({ email: `new${Date.now()}@example.com` });
    await completeOnboarding(w.ctx, uid, input);
    expect((await w.r.user(uid).get()).data()).toMatchObject({
      displayName: 'Ann',
      plan: 'free',
      onboardingComplete: true,
      hasDevice: false,
      createdAt: START,
    });
    await registerDevice(w.ctx, uid, {
      deviceId: DEVICE,
      platform: 'ios',
      pushKind: 'apnsVoip',
      pushToken: 'tok',
      alertToken: null,
    });
    w.clock.now += DAY;
    await completeOnboarding(w.ctx, uid, { ...input, displayName: 'Ann B' });
    expect((await w.r.user(uid).get()).data()).toMatchObject({
      displayName: 'Ann B',
      hasDevice: true,
      createdAt: START,
    });
    expect((await w.r.profile(uid).get()).data()).toEqual({ displayName: 'Ann B', photoURL: null, tint: null });
    await updateProfile(w.ctx, uid, { displayName: 'Annie' });
    expect((await w.r.profile(uid).get()).data()).toEqual({ displayName: 'Annie', photoURL: null, tint: null });
    await deleteAccount(w.ctx, uid);
    // The old sign-in still works for a while. It must not bring anything back.
    await expectError(completeOnboarding(w.ctx, uid, input), 'signedOut');
    await expectError(updateProfile(w.ctx, uid, { displayName: 'X' }), 'notFound');
  });

  it('pauses for as long as asked', async () => {
    await w.addUser('ann');
    const paused = async (pause: 'off' | 'day' | 'week' | 'indefinite') => {
      await setPaused(w.ctx, 'ann', { pause });
      const { ringsPaused, pausedUntil } = (await w.r.user('ann').get()).data() ?? {};
      return [ringsPaused, pausedUntil];
    };
    expect(await paused('day')).toEqual([true, START + DAY]);
    expect(await paused('week')).toEqual([true, START + 7 * DAY]);
    expect(await paused('indefinite')).toEqual([true, null]);
    expect(await paused('off')).toEqual([false, null]);
    await skipToday(w.ctx, 'ann', { skip: true });
    expect((await w.r.user('ann').get()).data()?.skipDate).toBe('2027-01-13');
    await skipToday(w.ctx, 'ann', { skip: false });
    expect((await w.r.user('ann').get()).data()?.skipDate).toBeNull();
  });

  it('knows which friends share no hours', async () => {
    await w.addUser('ann', { availability: everyDay('18:00', '21:00') });
    await w.addUser('bob', { availability: everyDay('20:00', '22:00') });
    await w.addUser('cat', { availability: everyDay('05:00', '06:00') });
    await w.befriend('ann', 'bob');
    await w.befriend('ann', 'cat');
    expect(await getSharedHours(w.ctx, 'ann')).toEqual({ noOverlap: ['cat'] });
  });
});

describe('devices', () => {
  const device = (deviceId: string, pushToken: string) => ({
    deviceId,
    pushToken,
    platform: 'android' as const,
    pushKind: 'fcm' as const,
    alertToken: null,
  });
  const hasDevice = async (uid: string) => (await w.r.user(uid).get()).data()?.hasDevice;

  it('moves a phone to whoever signed in last', async () => {
    await w.addUser('ann', { hasDevice: false });
    await w.addUser('bob', { hasDevice: false });
    await registerDevice(w.ctx, 'ann', device('phone-0001', 'same-token'));
    expect(await hasDevice('ann')).toBe(true);
    await registerDevice(w.ctx, 'bob', device('phone-0001', 'same-token'));
    expect(await hasDevice('ann')).toBe(false);
    expect(await hasDevice('bob')).toBe(true);
    await unregisterDevice(w.ctx, 'bob', { deviceId: 'phone-0001' });
    expect(await hasDevice('bob')).toBe(false);
  });
  it('keeps the ten newest', async () => {
    await w.addUser('ann', { hasDevice: false });
    for (let i = 0; i < 12; i++) {
      w.clock.now += 1000;
      await registerDevice(w.ctx, 'ann', device(`phone-00${10 + i}`, `token-${i}`));
    }
    const ids = (await w.db.collection('users/ann/devices').get()).docs.map((d) => d.id).sort();
    expect(ids).toHaveLength(10);
    expect(ids[0]).toBe('phone-0012');
  });
  it('refuses a stand-in device outside the emulator', async () => {
    await w.addUser('ann');
    await expectError(
      registerDevice(w.ctx, 'ann', { ...device('phone-0001', 'x'), pushKind: 'local' }),
      'invalid',
    );
  });
});

describe('invites', () => {
  beforeEach(async () => {
    for (const u of ['ann', 'bob', 'cat']) await w.addUser(u);
  });
  const redeem = (uid: string, code: string) => redeemInvite(w.ctx, uid, { code });

  it('become a request the inviter accepts', async () => {
    const { code, url, expiresAt } = await createInvite(w.ctx, 'ann');
    expect(code).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(url).toBe(`https://example.com/i/${code}`); // The app's invite page.
    expect(expiresAt).toBe(START + LIMITS.inviteTtlMs);
    expect(await previewInvite(w.ctx, null, { code })).toEqual({
      valid: true,
      displayName: 'Name of ann',
      photoURL: null,
    });
    const first = await redeem('bob', code);
    expect(first).toEqual({ friendUid: 'ann', displayName: 'Name of ann', status: 'pending' });
    expect(await redeem('bob', code)).toEqual(first); // Twice is harmless.
    expect((await w.r.invite(code).get()).data()?.useCount).toBe(1);
    await expectError(respondToFriendRequest(w.ctx, 'bob', { friendUid: 'ann', accept: true }), 'notFound');
    await expectError(respondToFriendRequest(w.ctx, 'cat', { friendUid: 'ann', accept: true }), 'notFound');
    await respondToFriendRequest(w.ctx, 'ann', { friendUid: 'bob', accept: true });
    expect((await w.r.friendship('ann', 'bob').get()).data()?.status).toBe('accepted');
    await expectError(redeem('bob', code), 'alreadyFriends');
    expect(w.pushes('note').map((n) => n.uid)).toEqual(['ann', 'bob']);
  });

  it('are accepted at once when both asked', async () => {
    const a = await createInvite(w.ctx, 'ann');
    const b = await createInvite(w.ctx, 'bob');
    await redeem('bob', a.code);
    expect((await redeem('ann', b.code)).status).toBe('accepted');
  });

  it('can be turned down, and nothing is left', async () => {
    const { code } = await createInvite(w.ctx, 'ann');
    await redeem('bob', code);
    await respondToFriendRequest(w.ctx, 'ann', { friendUid: 'bob', accept: false });
    expect(await w.count('friendships')).toBe(0);
  });

  it('do not ask again with the same link after a no, but a newer link does', async () => {
    const { code } = await createInvite(w.ctx, 'ann');
    await redeem('bob', code);
    await respondToFriendRequest(w.ctx, 'ann', { friendUid: 'bob', accept: false });
    const notes = w.pushes('note').length;
    await expectError(redeem('bob', code), 'inviteInvalid');
    expect(w.pushes('note')).toHaveLength(notes);
    expect((await redeem('cat', code)).status).toBe('pending'); // Everyone else can still use it.
    w.clock.now += 1000;
    const newer = await createInvite(w.ctx, 'ann');
    expect((await redeem('bob', newer.code)).status).toBe('pending');
    expect(await w.count('declines')).toBe(0);
  });

  it('stop working when expired, used up, your own, or never real', async () => {
    const { code } = await createInvite(w.ctx, 'ann');
    await expectError(redeem('ann', code), 'inviteOwn');
    await w.r.invite(code).update({ useCount: LIMITS.inviteMaxUses });
    const usedUp = await expectError(redeem('bob', code), 'inviteInvalid');
    const other = await createInvite(w.ctx, 'ann');
    w.clock.now = other.expiresAt;
    expect(await expectError(redeem('bob', other.code), 'inviteInvalid')).toBe(usedUp);
    expect(await expectError(redeem('bob', 'NoSuchCodeAtAll12345'), 'inviteInvalid')).toBe(usedUp);
    const nothing = { valid: false, displayName: null, photoURL: null };
    for (const c of [code, other.code, 'NoSuchCodeAtAll12345'])
      expect(await previewInvite(w.ctx, null, { code: c })).toEqual(nothing);
    expect(await w.count('friendships')).toBe(0);
  });

  it('never let more people in than allowed, even all at once', async () => {
    const { code } = await createInvite(w.ctx, 'ann');
    await w.r.invite(code).update({ maxUses: 1 });
    const results = await Promise.allSettled([redeem('bob', code), redeem('cat', code)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('look broken, not blocked, to someone who was blocked', async () => {
    const { code } = await createInvite(w.ctx, 'ann');
    await blockUser(w.ctx, 'ann', { friendUid: 'bob' });
    const blocked = await expectError(redeem('bob', code), 'inviteInvalid');
    expect(blocked).toBe(await expectError(redeem('bob', 'NoSuchCodeAtAll12345'), 'inviteInvalid'));
    expect((await previewInvite(w.ctx, 'bob', { code })).valid).toBe(false);
    expect(await listBlocked(w.ctx, 'ann')).toEqual({ people: [{ uid: 'bob', displayName: 'Name of bob' }] });
    expect(await listBlocked(w.ctx, 'bob')).toEqual({ people: [] });
    await unblockUser(w.ctx, 'ann', { friendUid: 'bob' });
    expect((await redeem('bob', code)).status).toBe('pending');
  });

  it('cannot be guessed at speed', async () => {
    for (let i = 0; i < 30; i++) await expectError(redeem('bob', `NoSuchCode${1000 + i}`), 'inviteInvalid');
    await expectError(redeem('bob', 'NoSuchCode9999'), 'slowDown');
  });
});

it('only real friends can set how often', async () => {
  await w.addUser('ann');
  await w.addUser('bob');
  await expectError(setFriendFrequency(w.ctx, 'ann', { friendUid: 'bob', frequency: 'more' }), 'notFound');
  await w.befriend('ann', 'bob');
  await setFriendFrequency(w.ctx, 'ann', { friendUid: 'bob', frequency: 'never' });
  expect((await w.r.pref('ann', 'bob').get()).data()).toEqual({ frequency: 'never' });
});

/** A finished, counted call, made through the real functions. */
const talk = async (a: string, b: string): Promise<string> => {
  const { callId } = await startCallback(w.ctx, a, { friendUid: b, deviceId: DEVICE });
  await answerCall(w.ctx, b, { callId, deviceId: DEVICE });
  for (const u of [a, b]) await markConnected(w.ctx, u, { callId });
  w.clock.now += T.callMs;
  await tickCall(w.ctx, callId);
  return callId;
};

describe('recaps', () => {
  it('arrive once, on the 1st, in the morning where each person lives', async () => {
    await w.addUser('ann', { timeZone: 'America/New_York' });
    await w.addUser('bob', { timeZone: 'Asia/Tokyo' });
    await w.addUser('cat');
    await w.befriend('ann', 'bob');
    await talk('ann', 'bob');
    w.sent.length = 0;
    w.clock.now = Date.UTC(2027, 0, 31, 23, 0);
    await makeRecaps(w.ctx);
    expect(await w.count('recaps')).toBe(0); // 8 in the morning in Tokyo.
    w.clock.now = Date.UTC(2027, 1, 1, 0, 0);
    await makeRecaps(w.ctx);
    await makeRecaps(w.ctx);
    expect(await w.count('recaps')).toBe(1);
    w.clock.now = Date.UTC(2027, 1, 1, 14, 0);
    await Promise.all([makeRecaps(w.ctx), makeRecaps(w.ctx)]);
    expect(await w.count('recaps')).toBe(2);
    expect((await w.r.recap('ann', '2027-01').get()).data()).toMatchObject({
      uid: 'ann',
      totalCalls: 1,
      totalSeconds: 300,
      mostCalled: 'bob',
      people: [{ uid: 'bob', displayName: 'Name of bob', calls: 1, seconds: 300 }],
    });
    // Nobody with a quiet month hears about it.
    expect(
      w
        .pushes('note')
        .map((n) => n.uid)
        .sort(),
    ).toEqual(['ann', 'bob']);
  });
});

describe('deleting an account', () => {
  it('leaves nothing that points to the person', async () => {
    const email = `gone${Date.now()}@example.com`;
    const { uid } = await w.auth.createUser({ email, displayName: 'Zelda Quill' });
    await completeOnboarding(w.ctx, uid, {
      displayName: 'Zelda Quill',
      photoURL: null,
      timeZone: 'UTC',
      availability: ALWAYS,
      isAdultConfirmed: true,
    });
    await registerDevice(w.ctx, uid, {
      deviceId: DEVICE,
      platform: 'ios',
      pushKind: 'apnsVoip',
      pushToken: 'zelda-token',
      alertToken: null,
    });
    for (const u of ['bob', 'cat', 'dan']) await w.addUser(u);
    await w.befriend(uid, 'bob');
    await w.befriend(uid, 'cat');
    await w.befriend('bob', 'cat');
    await w.prefer(uid, 'bob', 'more');
    await w.prefer('bob', uid, 'less');
    await createInvite(w.ctx, uid);
    const { code } = await createInvite(w.ctx, 'dan');
    await redeemInvite(w.ctx, uid, { code });
    const old = await talk(uid, 'bob');
    await talk('bob', 'cat');
    w.clock.now = Date.UTC(2027, 1, 1, 12, 0);
    await makeRecaps(w.ctx);
    await blockUser(w.ctx, uid, { friendUid: 'dan' });
    await reportUser(w.ctx, 'bob', {
      friendUid: uid,
      reason: 'other',
      details: 'Zelda Quill said something',
    });
    await reportUser(w.ctx, uid, { friendUid: 'bob', reason: 'other', details: 'hm' });
    await saveRing(w.ctx, {
      members: [uid, 'cat'],
      localDates: ['2027-02-02', '2027-02-02'],
      scheduledFor: w.clock.now + DAY,
    });
    const live = await startCallback(w.ctx, uid, { friendUid: 'bob', deviceId: DEVICE });
    await answerCall(w.ctx, 'bob', { callId: live.callId, deviceId: DEVICE });

    const names = [uid, 'Zelda', 'Quill', email, 'zelda-token'];
    const mentions = async () =>
      (await everything(w)).filter((d) =>
        names.some((n) => `${d.path} ${JSON.stringify(d.data)}`.includes(n)),
      );
    expect((await mentions()).length).toBeGreaterThan(15);

    expect(await deleteAccount(w.ctx, uid)).toEqual({ ok: true });
    expect((await mentions()).map((d) => d.path)).toEqual([]);
    await expect(w.auth.getUser(uid)).rejects.toMatchObject({ code: 'auth/user-not-found' });

    // Friends keep their own memories, without the name.
    expect((await w.call(old)).members).toContain(DELETED_UID);
    expect((await w.call(old)).startedBy).toBe(DELETED_UID);
    expect((await w.db.collection(`calls/${old}/private`).get()).size).toBe(0);
    const recap = (await w.r.recap('bob', '2027-01').get()).data() as RecapDoc;
    expect(recap.totalCalls).toBe(2);
    expect(recap.people.map((p) => p.displayName).sort()).toEqual([DELETED_NAME, 'Name of cat']);
    expect((await w.call(live.callId)).status).toBe('failed');
    expect((await w.r.myCall('bob').get()).exists).toBe(false);
    expect(await w.count('dailySlots')).toBe(0);
    expect((await w.r.friendship('bob', 'cat').get()).exists).toBe(true);

    expect(await deleteAccount(w.ctx, uid)).toEqual({ ok: true }); // Twice is harmless.
  });

  it('works while the phone is still ringing, and when both leave at once', async () => {
    await w.addUser('ann');
    await w.addUser('bob');
    await w.befriend('ann', 'bob');
    await talk('ann', 'bob');
    w.clock.now += 11 * 60_000;
    await saveRing(w.ctx, {
      members: ['ann', 'bob'],
      localDates: ['2027-01-13', '2027-01-13'],
      scheduledFor: w.clock.now,
    });
    await dispatchDue(w.ctx);
    await deleteAccount(w.ctx, 'ann');
    expect(
      (await everything(w)).filter((d) => `${d.path} ${JSON.stringify(d.data)}`.includes('ann')),
    ).toEqual([]);
    await deleteAccount(w.ctx, 'bob');
    for (const d of (await w.db.collection('calls').get()).docs)
      expect(d.get('members')).toEqual([DELETED_UID, DELETED_UID]);
    expect(await planAll(w.ctx)).toBe(0);
  });

  it('handles more documents than one batch can hold', async () => {
    await w.addUser('ann');
    await w.addUser('bob');
    const batch = w.db.batch();
    for (let i = 0; i < 450; i++)
      batch.set(w.db.doc(`rateLimits/x${i}`), { uids: ['ann'], windowStart: 0, count: 1 });
    await batch.commit();
    await deleteAccount(w.ctx, 'ann');
    expect(await w.count('rateLimits')).toBe(0);
  });
});
