import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { everyDay, LIMITS } from '@app/shared';
import { deleteAccount } from '../../src/core/account';
import { exportMyData } from '../../src/core/export';
import {
  checkUsername, confirmPhone, findPerson, matchContacts, removePhone, requestFriend, setFindable, setUsername, startPhone,
} from '../../src/core/finding';
import { blockUser, respondToFriendRequest } from '../../src/core/friends';
import { completeOnboarding, updateProfile } from '../../src/core/people';
import { tidy } from '../../src/core/upkeep';
import { invoke } from '../../src/invoke';
import { everything, expectError, makeWorld } from './world';

const w = makeWorld('finding');
afterAll(w.close);
beforeEach(async () => {
  await w.clear();
  for (const u of ['ann', 'bob', 'cat']) await w.addUser(u);
});
const DAY = 86_400_000;
const PHONE = { ann: '+12025550101', bob: '+12025550102', cat: '+12025550103' };
const prove = (uid: string, phone: string) => confirmPhone(w.ctx, uid, { phone, code: '123456' });
const friendship = async (a: string, b: string) => (await w.r.friendship(a, b).get()).data();
const find = async (uid: string, username: string) => (await findPerson(w.ctx, uid, { username })).person;
const match = async (uid: string, ...phones: string[]) => (await matchContacts(w.ctx, uid, { phones })).people;

describe('usernames', () => {
  it('belong to one person, even when two ask at once', async () => {
    const both = await Promise.allSettled(['ann', 'bob'].map((u) => setUsername(w.ctx, u, { username: 'sunny' })));
    expect(both.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const { free, ideas } = await checkUsername(w.ctx, 'cat', { username: 'sunny' });
    expect(free).toBe(false);
    expect(ideas).toHaveLength(3);
    for (const i of ideas) expect(i).toMatch(/^sunny\d+$/);
    await expectError(setUsername(w.ctx, 'cat', { username: 'admin' }), 'usernameTaken');
  });
  it('an old name is held, then set free', async () => {
    await setUsername(w.ctx, 'ann', { username: 'sunny' });
    await setUsername(w.ctx, 'ann', { username: 'rainy' });
    expect((await w.r.profile('ann').get()).data()).toMatchObject({ username: 'rainy', displayName: 'Name of ann' });
    expect(await find('bob', 'sunny')).toBeNull();
    await expectError(setUsername(w.ctx, 'bob', { username: 'sunny' }), 'usernameTaken');
    await tidy(w.ctx);
    expect((await w.r.username('sunny').get()).exists).toBe(true);
    w.clock.now += LIMITS.usernameHoldMs + 1;
    expect((await checkUsername(w.ctx, 'bob', { username: 'sunny' })).free).toBe(true);
    await tidy(w.ctx);
    expect((await w.r.username('sunny').get()).exists).toBe(false);
    expect((await w.r.username('rainy').get()).exists).toBe(true);
  });
  it('changes are limited, and stay when the profile changes', async () => {
    for (const u of ['one', 'two', 'three']) await setUsername(w.ctx, 'ann', { username: u });
    await expectError(setUsername(w.ctx, 'ann', { username: 'four' }), 'slowDown');
    await updateProfile(w.ctx, 'ann', { displayName: 'Annie' });
    expect((await w.r.profile('ann').get()).data()).toMatchObject({ username: 'three', displayName: 'Annie' });
  });
  it('signing up takes one, or stops without leaving half an account', async () => {
    await setUsername(w.ctx, 'ann', { username: 'sunny' });
    const { uid } = await w.auth.createUser({});
    const form = { displayName: 'New', photoURL: null, timeZone: 'UTC', availability: everyDay('18:00', '21:00'), isAdultConfirmed: true as const };
    await expectError(completeOnboarding(w.ctx, uid, { ...form, username: 'sunny' }), 'usernameTaken');
    expect((await w.r.user(uid).get()).exists).toBe(false);
    await completeOnboarding(w.ctx, uid, { ...form, username: 'fresh' });
    // Doing it again is no way around the limit on changes.
    await completeOnboarding(w.ctx, uid, { ...form, username: 'another' });
    expect((await w.r.user(uid).get()).data()?.username).toBe('fresh');
    expect((await w.r.username('another').get()).exists).toBe(false);
  });
});

describe('finding someone by username', () => {
  beforeEach(() => setUsername(w.ctx, 'bob', { username: 'bobby' }));
  it('shows a name and a face, asks, and becomes friends on a yes', async () => {
    expect(await find('ann', 'bobby')).toEqual({ displayName: 'Name of bob', photoURL: null, tint: null, username: 'bobby', relation: 'none' });
    expect(await find('bob', 'bobby')).toMatchObject({ relation: 'me' });
    expect(await requestFriend(w.ctx, 'ann', { username: 'bobby' })).toEqual({ displayName: 'Name of bob', status: 'pending' });
    await requestFriend(w.ctx, 'ann', { username: 'bobby' });
    expect(w.pushes('note', 'bob')).toHaveLength(1); // Asking twice tells them once.
    expect(await find('ann', 'bobby')).toMatchObject({ relation: 'iAsked' });
    await respondToFriendRequest(w.ctx, 'bob', { friendUid: 'ann', accept: true });
    expect(await find('ann', 'bobby')).toMatchObject({ relation: 'friends' });
    await expectError(requestFriend(w.ctx, 'ann', { username: 'bobby' }), 'alreadyFriends');
    await expectError(requestFriend(w.ctx, 'bob', { username: 'bobby' }), 'invalid');
  });
  it('asking someone who already asked me is a yes from both', async () => {
    await setUsername(w.ctx, 'ann', { username: 'annie' });
    await requestFriend(w.ctx, 'ann', { username: 'bobby' });
    expect(await requestFriend(w.ctx, 'bob', { username: 'annie' })).toMatchObject({ status: 'accepted' });
  });
  it('hidden, blocked, closed, "Not now" and nobody all look exactly the same', async () => {
    const nothing = { person: null };
    const message = await expectError(requestFriend(w.ctx, 'ann', { username: 'nobody' }), 'notFound');
    const same = async () => {
      expect(await findPerson(w.ctx, 'ann', { username: 'bobby' })).toEqual(nothing);
      expect(await expectError(requestFriend(w.ctx, 'ann', { username: 'bobby' }), 'notFound')).toBe(message);
      expect(await friendship('ann', 'bob')).toBeUndefined();
    };
    await setFindable(w.ctx, 'bob', { username: false });
    await same();
    await setFindable(w.ctx, 'bob', { username: true });
    await blockUser(w.ctx, 'bob', { friendUid: 'ann' });
    await same();
    await w.r.block('bob', 'ann').delete();
    await w.db.doc('suspensions/bob').set({ at: 1 });
    await same();
    await w.db.doc('suspensions/bob').delete();
    await requestFriend(w.ctx, 'ann', { username: 'bobby' });
    await respondToFriendRequest(w.ctx, 'bob', { friendUid: 'ann', accept: false });
    await same();
    w.clock.now += LIMITS.declineMs + 1;
    expect(await find('ann', 'bobby')).not.toBeNull();
  });
  it('someone who said "Not now" can still change their mind and ask', async () => {
    await setUsername(w.ctx, 'ann', { username: 'annie' });
    await requestFriend(w.ctx, 'ann', { username: 'bobby' });
    await respondToFriendRequest(w.ctx, 'bob', { friendUid: 'ann', accept: false });
    expect(await requestFriend(w.ctx, 'bob', { username: 'annie' })).toMatchObject({ status: 'pending' });
    expect(await requestFriend(w.ctx, 'ann', { username: 'bobby' })).toMatchObject({ status: 'accepted' });
  });
  it('nobody can ask the whole world', async () => {
    for (let i = 0; i < 20; i++) await requestFriend(w.ctx, 'ann', { username: 'nobody' }).catch(() => undefined);
    await expectError(requestFriend(w.ctx, 'ann', { username: 'bobby' }), 'slowDown');
  });
});

describe('phone numbers and contacts', () => {
  it('needs the right code, and stores only two digits', async () => {
    await startPhone(w.ctx, 'ann', { phone: PHONE.ann });
    expect(w.texts).toEqual([PHONE.ann]);
    await expectError(confirmPhone(w.ctx, 'ann', { phone: PHONE.ann, code: '000000' }), 'codeWrong');
    expect((await w.r.user('ann').get()).data()?.phone).toBeUndefined();
    await prove('ann', PHONE.ann);
    expect((await w.r.user('ann').get()).data()?.phone).toEqual({ end: '01', country: 'US' });
    expect(JSON.stringify(await everything(w))).not.toContain('2025550101');
  });
  it('sending is limited for a person, for a number, and for everyone', async () => {
    for (let i = 0; i < 5; i++) await startPhone(w.ctx, 'ann', { phone: PHONE.cat });
    await expectError(startPhone(w.ctx, 'ann', { phone: PHONE.ann }), 'slowDown');
    await expectError(startPhone(w.ctx, 'bob', { phone: PHONE.cat }), 'slowDown');
    for (let i = 0; i < 5; i++) await startPhone(w.ctx, 'bob', { phone: PHONE.bob });
    for (let i = 0; i < 2; i++) await startPhone(w.ctx, 'cat', { phone: PHONE.ann });
    await expectError(startPhone(w.ctx, 'cat', { phone: PHONE.ann }), 'slowDown');
    expect(w.texts).toHaveLength(12);
  });
  it('finds people I know, and nothing else', async () => {
    for (const u of ['ann', 'bob', 'cat'] as const) await prove(u, PHONE[u]);
    await w.befriend('ann', 'cat');
    expect(await match('ann', PHONE.ann, PHONE.bob, PHONE.bob, PHONE.cat, '+12025550199')).toEqual([
      { displayName: 'Name of bob', photoURL: null, tint: null, username: null, phone: PHONE.bob },
    ]);
    expect(await requestFriend(w.ctx, 'ann', { phone: PHONE.bob })).toMatchObject({ status: 'pending' });
    expect(await match('ann', PHONE.bob)).toEqual([]);
  });
  it('keeps no trace of the contacts someone looked for', async () => {
    await prove('ann', PHONE.ann);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await invoke(() => w.ctx, 'matchContacts', 'ann', { phones: ['+12025550188'] });
    await expect(invoke(() => w.ctx, 'matchContacts', 'ann', { phones: ['+12025550188', 'junk'] })).rejects.toThrow();
    const kept = JSON.stringify(await everything(w));
    expect(kept).not.toContain('5550188');
    expect(kept).not.toContain(w.ctx.phones?.id('+12025550188'));
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
  it('only works both ways, and leaves out people who turned it off', async () => {
    await prove('bob', PHONE.bob);
    await expectError(matchContacts(w.ctx, 'ann', { phones: [PHONE.bob] }), 'notAllowed');
    await expectError(requestFriend(w.ctx, 'ann', { phone: PHONE.bob }), 'notAllowed');
    await prove('ann', PHONE.ann);
    await setFindable(w.ctx, 'bob', { phone: false });
    expect(await match('ann', PHONE.bob)).toEqual([]);
    await expectError(requestFriend(w.ctx, 'ann', { phone: PHONE.bob }), 'notFound');
    await setFindable(w.ctx, 'bob', { phone: true });
    await removePhone(w.ctx, 'bob');
    expect(await match('ann', PHONE.bob)).toEqual([]);
    for (let i = 0; i < 3; i++) await match('ann', PHONE.bob);
    await expectError(matchContacts(w.ctx, 'ann', { phones: [] }), 'slowDown');
  });
  it('a number moves to whoever holds it now, and an old number stops working', async () => {
    await prove('bob', PHONE.bob);
    await prove('cat', PHONE.bob);
    expect((await w.r.user('bob').get()).data()?.phone).toBeUndefined();
    await prove('cat', PHONE.cat);
    expect(await w.count('phones')).toBe(1);
  });
  it('is off until texts are set up, and the rest still works', async () => {
    const off = { ...w.ctx, phones: null };
    await expectError(startPhone(off, 'ann', { phone: PHONE.ann }), 'notAllowed');
    await setUsername(off, 'bob', { username: 'bobby' });
    expect(await requestFriend(off, 'ann', { username: 'bobby' })).toMatchObject({ status: 'pending' });
  });
});

it('the download and deletion cover all of it', async () => {
  const { uid } = await w.auth.createUser({});
  await w.addUser(uid);
  await setUsername(w.ctx, uid, { username: 'leaving' });
  await prove(uid, PHONE.ann);
  await setUsername(w.ctx, 'bob', { username: 'bobby' });
  await requestFriend(w.ctx, 'bob', { username: 'leaving' });
  await respondToFriendRequest(w.ctx, uid, { friendUid: 'bob', accept: false });
  const data = JSON.parse((await exportMyData(w.ctx, uid)).file);
  expect(data.profile.username).toBe('leaving');
  expect(data.settings).toMatchObject({ phoneNumberEndsIn: '01', friendsCanFindMeBy: { username: true, phoneNumber: true } });
  await deleteAccount(w.ctx, uid);
  expect(JSON.stringify(await everything(w))).not.toContain(uid);
  expect((await checkUsername(w.ctx, 'cat', { username: 'leaving' })).free).toBe(true);
  w.clock.now += DAY;
});
