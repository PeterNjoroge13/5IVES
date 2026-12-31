import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { makeWorld, rulesFor, START } from './world';

const w = makeWorld('rules');
let env: RulesTestEnvironment;
const as = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore;

const CALL = { members: ['ann', 'bob'], kind: 'daily', status: 'ringing', ringingAt: START };
beforeAll(async () => {
  env = await rulesFor(w.projectId);
  await w.clear();
  for (const u of ['ann', 'bob', 'pam', 'eve']) await w.addUser(u);
  await w.befriend('ann', 'bob');
  await w.befriend('ann', 'pam', { status: 'pending' });
  await w.prefer('ann', 'bob', 'never');
  const docs: Record<string, object> = {
    'calls/c1': CALL,
    'calls/c1/private/ann': { declinedAt: 1 },
    'calls/c1/private/bob': { votedAt: 1 },
    'users/ann/state/call': { callId: 'c1', phase: 'ringing' },
    'scheduledRings/r1': { members: ['ann', 'bob'], scheduledFor: START + 86_400_000 },
    'dailySlots/ann_2027-01-14': { uid: 'ann', scheduledFor: START + 86_400_000 },
    'pairStats/ann_bob': { members: ['ann', 'bob'], missStreak: 2 },
    'invites/code1234': { createdBy: 'ann' },
    'blocks/bob_ann': { blocker: 'bob', blocked: 'ann' },
    'reports/x': { reporter: 'bob', about: 'ann' },
    'rateLimits/callback_ann': { uids: ['ann'] },
    'suspensions/ann': { why: 'x' },
    'config/app': { minVersion: { ios: '1.0.0' } },
    'config/other': { secret: true },
    'recaps/ann_202612': { uid: 'ann', month: '2026-12' },
    'devOutbox/ann/pushes/p1': { type: 'note' },
    'callTimings/c1': { ringMs: 1 },
    'devSettings/timing': { fast: true },
    'devFriends/c1_bob': { friendUid: 'bob' },
  };
  for (const [path, data] of Object.entries(docs)) await w.db.doc(path).set(data);
});
afterAll(async () => {
  await env.cleanup();
  await w.close();
});

const read = (uid: string | null, path: string) => getDoc(doc(as(uid), path));

describe('what belongs to me', () => {
  it.each([
    'users/ann',
    'publicProfiles/ann',
    'users/ann/state/call',
    'friendships/ann_bob',
    'friendPrefs/ann/friends/bob',
    'calls/c1',
    'recaps/ann_202612',
    'devOutbox/ann/pushes/p1',
    'publicProfiles/bob',
    'publicProfiles/pam',
    'users/ann',
  ])('I can read %s', async (path) => {
    await assertSucceeds(read('ann', path));
  });

  it('the lists the app listens to work', async () => {
    const db = as('ann');
    const mine = where('members', 'array-contains', 'ann');
    await assertSucceeds(getDocs(query(collection(db, 'friendships'), mine)));
    await assertSucceeds(getDocs(query(collection(db, 'calls'), mine, orderBy('ringingAt', 'desc'))));
    await assertSucceeds(getDocs(query(collection(db, 'recaps'), where('uid', '==', 'ann'))));
    await assertSucceeds(getDocs(collection(db, 'friendPrefs/ann/friends')));
    await assertSucceeds(getDocs(collection(db, 'devOutbox/ann/pushes')));
  });
  it('a missing call state is an empty answer, not an error', async () => {
    await assertSucceeds(read('bob', 'users/bob/state/call'));
  });
  it('the oldest version that still works is no secret, even before signing in', async () => {
    await assertSucceeds(read(null, 'config/app'));
  });
  it('someone with a pending request sees my name', async () => {
    await assertSucceeds(read('pam', 'publicProfiles/ann'));
  });
});

describe("what doesn't", () => {
  it.each([
    'users/ann',
    'publicProfiles/ann',
    'users/ann/state/call',
    'users/ann/devices/device-main',
    'friendships/ann_bob',
    'friendPrefs/ann/friends/bob',
    'calls/c1',
    'recaps/ann_202612',
    'devOutbox/ann/pushes/p1',
  ])('a stranger and a signed-out visitor cannot read %s', async (path) => {
    await assertFails(read('eve', path));
    await assertFails(read(null, path));
  });
  it.each([
    'users/ann',
    'users/ann/state/call',
    'friendPrefs/ann/friends/bob',
    'recaps/ann_202612',
    'devOutbox/ann/pushes/p1',
  ])('even my friend cannot read %s', async (path) => {
    await assertFails(read('bob', path));
  });
  it.each([
    'scheduledRings/r1',
    'dailySlots/ann_2027-01-14',
    'pairStats/ann_bob',
    'calls/c1/private/ann',
    'calls/c1/private/bob',
    'invites/code1234',
    'blocks/bob_ann',
    'reports/x',
    'rateLimits/callback_ann',
    'suspensions/ann',
    'config/other',
    'users/ann/devices/device-main',
    'callTimings/c1',
    'devSettings/timing',
    'devFriends/c1_bob',
    'something/else',
  ])('nobody can read %s', async (path) => {
    for (const uid of ['ann', 'bob', 'eve', null]) await assertFails(read(uid, path));
  });
  it("tomorrow's ring can't be found by searching", async () => {
    const db = as('ann');
    await assertFails(
      getDocs(query(collection(db, 'scheduledRings'), where('members', 'array-contains', 'ann'))),
    );
    await assertFails(getDocs(query(collection(db, 'dailySlots'), where('uid', '==', 'ann'))));
    await assertFails(getDocs(query(collectionGroup(db, 'private'))));
    await assertFails(getDocs(query(collectionGroup(db, 'devices'))));
  });
  it('nobody can browse people, calls or friendships', async () => {
    const db = as('ann');
    for (const c of [
      'users',
      'publicProfiles',
      'calls',
      'friendships',
      'recaps',
      'invites',
      'blocks',
      'reports',
    ])
      await assertFails(getDocs(collection(db, c)));
    await assertFails(getDocs(query(collection(db, 'calls'), where('members', 'array-contains', 'bob'))));
    await assertFails(getDocs(query(collection(db, 'recaps'), where('uid', '==', 'bob'))));
  });
});

describe('writing', () => {
  it.each([
    'users/ann',
    'publicProfiles/ann',
    'users/ann/state/call',
    'users/ann/devices/device-main',
    'friendships/ann_bob',
    'friendPrefs/ann/friends/bob',
    'calls/c1',
    'calls/c1/private/ann',
    'scheduledRings/r1',
    'dailySlots/ann_2027-01-14',
    'recaps/ann_202612',
    'invites/code1234',
    'blocks/bob_ann',
    'reports/x',
    'pairStats/ann_bob',
    'config/app',
    'devOutbox/ann/pushes/p1',
  ])('the app can never write %s', async (path) => {
    const ref = doc(as('ann'), path);
    await assertFails(setDoc(ref, { weekStreak: 99 }));
    await assertFails(updateDoc(ref, { weekStreak: 99 }));
    await assertFails(deleteDoc(ref));
  });
  it('or create anything new', async () => {
    await assertFails(
      setDoc(doc(as('eve'), 'friendships/ann_eve'), { members: ['ann', 'eve'], status: 'accepted' }),
    );
    await assertFails(setDoc(doc(as('eve'), 'calls/new'), { members: ['ann', 'eve'] }));
  });
});
