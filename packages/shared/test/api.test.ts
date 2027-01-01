import { describe, expect, it } from 'vitest';
import { LIMITS, api, availabilitySchema, devApi, displayNameSchema, everyDay, photoSchema, timeWindowSchema, type ApiName } from '../src';

const ok = (name: ApiName, value: unknown) => api[name].safeParse(value).success;
const evenings = everyDay('18:00', '21:00');
const DEVICE = 'device-12345';
const onboarding = { displayName: 'Ann', photoURL: null, timeZone: 'Africa/Nairobi', availability: evenings, isAdultConfirmed: true };

const valid: Record<ApiName, unknown> = {
  completeOnboarding: onboarding,
  updateProfile: { displayName: 'Ann' },
  checkUsername: { username: 'ann' },
  setUsername: { username: 'ann' },
  setFindable: { phone: false },
  startPhone: { phone: '+12025550123' },
  confirmPhone: { phone: '+12025550123', code: '123456' },
  removePhone: {},
  findPerson: { username: 'ann' },
  matchContacts: { phones: ['+12025550123'] },
  requestFriend: { username: 'ann' },
  setRhythm: { rhythm: 'weekly' },
  updateAvailability: { availability: evenings },
  setPaused: { pause: 'week' },
  skipToday: { skip: true },
  createInvite: {},
  previewInvite: { code: 'abcd1234' },
  redeemInvite: { code: 'abcd1234' },
  respondToFriendRequest: { friendUid: 'bob', accept: false },
  removeFriend: { friendUid: 'bob' },
  setFriendFrequency: { friendUid: 'bob', frequency: 'never' },
  setFriendNote: { friendUid: 'bob', note: 'New job' },
  setInFeed: { on: false },
  getFeed: {},
  getSharedHours: {},
  registerDevice: { deviceId: DEVICE, platform: 'ios', pushKind: 'apnsVoip', pushToken: 't', alertToken: null },
  unregisterDevice: { deviceId: DEVICE },
  answerCall: { callId: 'c1', deviceId: DEVICE },
  declineCall: { callId: 'c1' },
  markConnected: { callId: 'c1' },
  nextStarter: { callId: 'c1', after: null },
  voteExtend: { callId: 'c1' },
  hangUp: { callId: 'c1' },
  tryFallback: { callId: 'c1', deviceId: DEVICE },
  startCallback: { friendUid: 'bob', deviceId: DEVICE },
  blockUser: { friendUid: 'bob' },
  unblockUser: { friendUid: 'bob' },
  listBlocked: {},
  reportUser: { friendUid: 'bob', reason: 'other', details: '' },
  exportMyData: {},
  reportProblem: { message: 'm', stack: '', where: '/home', version: '1.0.0', platform: 'ios' },
  deleteAccount: { confirm: true },
};

describe('every function', () => {
  it.each(Object.entries(valid) as [ApiName, object][])('%s accepts good input and refuses extras and junk', (name, value) => {
    expect(ok(name, value)).toBe(true);
    expect(ok(name, { ...value, isAdmin: true })).toBe(false);
    for (const junk of [null, undefined, 'x', 7, []]) expect(ok(name, junk)).toBe(false);
    for (const key of Object.keys(value)) {
      expect(ok(name, { ...value, [key]: { $ne: 1 } })).toBe(false);
      const { [key]: _, ...rest } = value as Record<string, unknown>;
      expect(ok(name, rest)).toBe(name === 'updateProfile' || name === 'setFindable');
    }
  });
  it('is covered above', () => expect(Object.keys(valid).sort()).toEqual(Object.keys(api).sort()));
});

describe('details', () => {
  it('asks one person at a time, by one thing, and sends a sane number of contacts', () => {
    expect(ok('requestFriend', { phone: '+12025550123' })).toBe(true);
    expect(ok('requestFriend', { phone: '+12025550123', username: 'ann' })).toBe(false);
    expect(ok('requestFriend', { friendUid: 'ann' })).toBe(false);
    for (const phone of ['2025550123', '+1 202 555 0123', '+0123456789', '+1']) expect(ok('startPhone', { phone })).toBe(false);
    expect(ok('matchContacts', { phones: Array(LIMITS.contactsMax + 1).fill('+12025550123') })).toBe(false);
  });
  it('IDs cannot reach another document', () => {
    for (const id of ['', 'a/b', 'a_b', 'x'.repeat(129)]) expect(ok('removeFriend', { friendUid: id })).toBe(false);
    for (const id of ['', 'a/b', 'x'.repeat(129)]) expect(ok('hangUp', { callId: id })).toBe(false);
    for (const id of ['short', 'has space', 'a/bcdefgh', 'x'.repeat(65)]) expect(ok('unregisterDevice', { deviceId: id })).toBe(false);
  });
  it('onboarding needs an adult and a real time zone', () => {
    expect(ok('completeOnboarding', { ...onboarding, isAdultConfirmed: false })).toBe(false);
    expect(ok('completeOnboarding', { ...onboarding, timeZone: 'Mars/Base' })).toBe(false);
    expect(ok('updateProfile', { timeZone: 'nope' })).toBe(false);
  });
  it('time windows', () => {
    const w = (start: string, end: string) => timeWindowSchema.safeParse({ start, end }).success;
    expect([w('18:00', '21:00'), w('22:00', '02:00'), w('00:00', '24:00'), w('23:00', '00:00')]).toEqual([true, true, true, true]);
    expect([w('18:00', '18:00'), w('24:00', '01:00'), w('9:00', '10:00'), w('18:60', '19:00'), w('25:00', '26:00')]).toEqual(Array(5).fill(false));
  });
  it('availability needs all seven days and at most six windows in each', () => {
    const { sun: _, ...six } = evenings;
    expect(availabilitySchema.safeParse(six).success).toBe(false);
    expect(availabilitySchema.safeParse({ ...evenings, sun: [] }).success).toBe(true);
    expect(availabilitySchema.safeParse({ ...evenings, sun: Array(7).fill({ start: '18:00', end: '19:00' }) }).success).toBe(false);
  });
  it('names are trimmed and limited', () => {
    expect(displayNameSchema.parse('  Ann ')).toBe('Ann');
    expect(displayNameSchema.safeParse('   ').success).toBe(false);
    expect(displayNameSchema.safeParse('x'.repeat(41)).success).toBe(false);
  });
  it('photos are small pictures, never links that could track who looks', () => {
    const p = (s: unknown) => photoSchema.safeParse(s).success;
    expect([p(null), p('data:image/png;base64,AAAA')]).toEqual([true, true]);
    expect([p('https://x.test/a.png'), p('http://x.test/a.png'), p('javascript:alert(1)'), p('data:image/svg+xml;base64,AAAA'), p('data:text/html;base64,AAAA')]).toEqual(Array(5).fill(false));
    expect(p(`data:image/png;base64,${'A'.repeat(LIMITS.photoMaxChars)}`)).toBe(false);
  });
  it('invite codes are trimmed, reports are limited, and dev defaults are filled in', () => {
    expect(api.redeemInvite.parse({ code: ' abcd1234 ' }).code).toBe('abcd1234');
    expect(ok('redeemInvite', { code: 'abc/1234' })).toBe(false);
    expect(ok('reportUser', { friendUid: 'bob', reason: 'other', details: 'x'.repeat(1001) })).toBe(false);
    expect(devApi.devRingMe.parse({})).toEqual({ fast: true, friend: 'answers' });
  });
});
