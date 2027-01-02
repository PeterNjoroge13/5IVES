import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { REAL_TIMING as T, type DailySlotDoc } from '@app/shared';
import { deleteAccount } from '../../src/core/account';
import { answerCall, hangUp, markConnected, tickCall } from '../../src/core/calls';
import { exportMyData } from '../../src/core/export';
import { blockUser, createInvite, removeFriend, reportUser, setFriendFrequency, setFriendNote } from '../../src/core/friends';
import { setRhythm, updateProfile } from '../../src/core/people';
import { dispatchDue, planAll, saveRing, startCallback, tryFallback } from '../../src/core/rings';
import { endSuspendedCalls, markHandled, oneReport, openReports, restore, setMinVersion, suspend, takeDown } from '../../src/core/safety';
import { beat, serverStatus, tidy } from '../../src/core/upkeep';
import { invoke } from '../../src/invoke';
import { DEVICE, everything, expectError, makeWorld, START, type World } from './world';

const w: World = makeWorld('care');
afterAll(w.close);
beforeEach(w.clear);
const DAY = 86_400_000;
const TODAY = '2027-01-13';

const slot = (uid: string, localDate: string, scheduledFor: number): Promise<unknown> =>
  w.r.slot(uid, localDate).set({ uid, localDate, ringId: 'old', scheduledFor, status: 'rung', fallbackUsed: false });
const slotsOf = async (uid: string) =>
  (await w.db.collection('dailySlots').where('uid', '==', uid).get()).docs.map((d) => d.data() as DailySlotDoc);

describe('how often', () => {
  beforeEach(async () => {
    for (const u of ['ann', 'bob']) await w.addUser(u);
    await w.befriend('ann', 'bob');
  });
  it('leaves quiet days for someone who asked for them', async () => {
    await setRhythm(w.ctx, 'ann', { rhythm: 'some' });
    await slot('ann', '2027-01-12', START - DAY);
    expect(await planAll(w.ctx)).toBe(0);
    await setRhythm(w.ctx, 'ann', { rhythm: 'daily' });
    expect(await planAll(w.ctx)).toBeGreaterThan(0);
  });
  it('lets go of a plan that no longer suits, and says nothing about it', async () => {
    await slot('ann', '2027-01-12', START - DAY);
    await saveRing(w.ctx, { members: ['ann', 'bob'], localDates: [TODAY, TODAY], scheduledFor: START + 3_600_000 });
    expect(await setRhythm(w.ctx, 'ann', { rhythm: 'some' })).toEqual({ ok: true });
    await planAll(w.ctx);
    expect((await slotsOf('ann')).map((s) => s.localDate)).toEqual(['2027-01-12']);
  });
  it('"Try someone else" respects it too', async () => {
    await w.addUser('cat', { rhythm: 'weekly' });
    await w.befriend('ann', 'cat');
    await slot('cat', '2027-01-11', START - 2 * DAY);
    await saveRing(w.ctx, { members: ['ann', 'bob'], localDates: [TODAY, TODAY], scheduledFor: START });
    await dispatchDue(w.ctx);
    const id = (await w.db.collection('scheduledRings').get()).docs[0]?.id as string;
    await answerCall(w.ctx, 'ann', { callId: id, deviceId: DEVICE });
    w.clock.now += T.ringMs;
    await tickCall(w.ctx, id);
    await expectError(tryFallback(w.ctx, 'ann', { callId: id, deviceId: DEVICE }), 'nobodyFree');
  });
});

describe('notes and colors', () => {
  it('a note is only for friends, survives a change of frequency, and goes when the friendship does', async () => {
    for (const u of ['ann', 'bob', 'eve']) await w.addUser(u);
    await w.befriend('ann', 'bob');
    await expectError(setFriendNote(w.ctx, 'ann', { friendUid: 'eve', note: 'hi' }), 'notFound');
    await setFriendNote(w.ctx, 'ann', { friendUid: 'bob', note: ' New job ' });
    await setFriendFrequency(w.ctx, 'ann', { friendUid: 'bob', frequency: 'more' });
    expect((await w.r.pref('ann', 'bob').get()).data()).toEqual({ note: 'New job', frequency: 'more' });
    expect((await w.r.pref('bob', 'ann').get()).exists).toBe(false);
    await removeFriend(w.ctx, 'bob', { friendUid: 'ann' });
    expect((await w.r.pref('ann', 'bob').get()).exists).toBe(false);
  });
  it('friends see the color, and nothing else that is new', async () => {
    await w.addUser('ann', { rhythm: 'weekly' });
    await updateProfile(w.ctx, 'ann', { tint: 3 });
    expect((await w.r.profile('ann').get()).data()).toEqual({ displayName: 'Name of ann', photoURL: null, tint: 3 });
  });
});

describe('downloading my data', () => {
  it('holds what is mine, and no secret of anyone else or of the planner', async () => {
    for (const u of ['ann', 'bob', 'dan']) await w.addUser(u);
    await w.befriend('ann', 'bob');
    await setFriendNote(w.ctx, 'ann', { friendUid: 'bob', note: 'Ask about Lagos' });
    await setFriendNote(w.ctx, 'bob', { friendUid: 'ann', note: 'BOBS SECRET' });
    await setFriendFrequency(w.ctx, 'bob', { friendUid: 'ann', frequency: 'less' });
    await blockUser(w.ctx, 'ann', { friendUid: 'dan' });
    const { callId } = await startCallback(w.ctx, 'ann', { friendUid: 'bob', deviceId: DEVICE });
    await answerCall(w.ctx, 'bob', { callId, deviceId: DEVICE });
    for (const u of ['ann', 'bob']) await markConnected(w.ctx, u, { callId });
    w.clock.now += 90_000;
    await hangUp(w.ctx, 'bob', { callId });
    await saveRing(w.ctx, { members: ['ann', 'bob'], localDates: ['2027-01-14', '2027-01-14'], scheduledFor: START + DAY });

    const { file } = await exportMyData(w.ctx, 'ann');
    const data = JSON.parse(file);
    expect(data.profile.name).toBe('Name of ann');
    expect(data.friends).toMatchObject([{ name: 'Name of bob', calls: 1, note: 'Ask about Lagos', howOften: 'normal' }]);
    expect(data.calls).toMatchObject([{ with: 'Name of bob', seconds: 90, talked: true }]);
    expect(data.blocked).toEqual(['Name of dan']);
    for (const secret of ['BOBS SECRET', 'less', '2027-01-14', 'ann-device-main', 'dailySlots', 'answeredAt'])
      expect(file, secret).not.toContain(secret);
    for (let i = 0; i < 4; i++) await exportMyData(w.ctx, 'ann');
    await expectError(exportMyData(w.ctx, 'ann'), 'slowDown');
  });
});

describe('keeping people safe', () => {
  it('a report waits to be handled, then an account can be closed at once', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { uid } = await w.auth.createUser({ email: `mean${Date.now()}@example.com` });
    await w.addUser(uid);
    await w.addUser('bob');
    await w.befriend(uid, 'bob');
    await reportUser(w.ctx, 'bob', { friendUid: uid, reason: 'harassment', details: 'Shouting' });
    expect(log).toHaveBeenCalledWith('NEW REPORT', expect.objectContaining({ reason: 'harassment' }));
    expect(JSON.stringify(log.mock.calls)).not.toContain('Shouting');
    const [report] = await openReports(w.ctx);
    expect(report).toMatchObject({ about: uid, aboutName: `Name of ${uid}`, total: 1 });

    const { callId } = await startCallback(w.ctx, uid, { friendUid: 'bob', deviceId: DEVICE });
    await suspend(w.ctx, uid, 'harassment');
    await endSuspendedCalls(w.ctx);
    expect(w.closed).toHaveLength(1);
    await markHandled(w.ctx, report?.id as string, 'closed');
    expect(await openReports(w.ctx)).toEqual([]);
    expect((await w.auth.getUser(uid)).disabled).toBe(true);
    expect((await w.r.myCall(uid).get()).exists).toBe(false);
    expect((await w.call(callId)).endedAt).not.toBeNull();
    // The sign-in they already hold is worth nothing.
    for (const [name, data] of [['setPaused', { pause: 'off' }], ['startCallback', { friendUid: 'bob', deviceId: DEVICE }], ['createInvite', {}]] as const)
      await expect(invoke(() => w.ctx, name, uid, data)).rejects.toMatchObject({ details: { code: 'closed' } });
    w.clock.now += DAY;
    await expectError(startCallback(w.ctx, 'bob', { friendUid: uid, deviceId: DEVICE }), 'unreachable');

    await restore(w.ctx, uid);
    await expect(invoke(() => w.ctx, 'setPaused', uid, { pause: 'off' })).resolves.toEqual({ ok: true });
    await w.auth.deleteUser(uid);
  });
  it('a report keeps what the reporter saw, and a bad picture can be taken down', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const photo = 'data:image/png;base64,AAAA';
    await w.addUser('ann', { photoURL: photo });
    await w.addUser('bob');
    await reportUser(w.ctx, 'bob', { friendUid: 'ann', reason: 'other', details: '' });
    await takeDown(w.ctx, 'ann', 'photo');
    await takeDown(w.ctx, 'ann', 'name');
    expect((await w.r.profile('ann').get()).data()).toMatchObject({ photoURL: null, displayName: 'Friend' });
    expect((await w.r.user('ann').get()).data()).toMatchObject({ photoURL: null, displayName: 'Friend' });
    const [open] = await openReports(w.ctx);
    expect(await oneReport(w.ctx, open?.id as string)).toMatchObject({ seen: { displayName: 'Name of ann', photoURL: photo } });
    await deleteAccount(w.ctx, 'ann');
    expect(JSON.stringify(await oneReport(w.ctx, open?.id as string))).not.toMatch(/ann|AAAA/);
  });
  it('notices when a regular job has stopped', async () => {
    expect((await serverStatus(w.ctx)).jobs.every((j) => j.late)).toBe(true);
    for (const job of ['plan', 'minute', 'hour'] as const) await beat(w.ctx, job);
    expect(await serverStatus(w.ctx)).toMatchObject({ openReports: 0, liveCalls: 0, jobs: [{ late: false }, { late: false }, { late: false }] });
    w.clock.now += 3_600_000;
    expect((await serverStatus(w.ctx)).jobs.filter((j) => j.late).map((j) => j.job).sort()).toEqual(['minute', 'plan']);
  });
  it('the oldest working version is set per kind of phone', async () => {
    await setMinVersion(w.ctx, 'ios', '1.2.0');
    await setMinVersion(w.ctx, 'android', '1.3.0');
    expect((await w.db.doc('config/app').get()).data()).toEqual({ minVersion: { ios: '1.2.0', android: '1.3.0' } });
  });
});

describe('tidying up', () => {
  it('deletes only what is old', async () => {
    await w.addUser('ann');
    await createInvite(w.ctx, 'ann');
    await slot('ann', TODAY, START);
    await w.db.doc('scheduledRings/r').set({ scheduledFor: START, status: 'rung', members: ['ann', 'bob'] });
    expect(await tidy(w.ctx)).toBe(0);
    w.clock.now = START + 15 * DAY;
    await createInvite(w.ctx, 'ann');
    await slot('ann', '2027-01-28', w.clock.now);
    expect(await tidy(w.ctx)).toBe(3);
    const left = (await everything(w)).map((d) => d.path.split('/')[0]);
    expect(left.sort()).toEqual(['dailySlots', 'invites', 'publicProfiles', 'rateLimits', 'users', 'users']);
  });
});
