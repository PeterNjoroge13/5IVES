// Plays a whole fast call over HTTP against the full emulator set, in real time.
// npx firebase emulators:exec --project demo-friendcall --only auth,firestore,functions,tasks "node functions/test/smoke.mjs"
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const project = process.env.GCLOUD_PROJECT ?? 'demo-friendcall';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
const db = getFirestore(initializeApp({ projectId: project }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const signUp = async () => {
  const res = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `smoke-${Math.random().toString(36).slice(2)}@demo.test`,
      password: 'demo-password',
      returnSecureToken: true,
    }),
  });
  const { idToken, localId } = await res.json();
  return { idToken, uid: localId };
};
const call = async (who, name, data = {}) => {
  const res = await fetch(`http://127.0.0.1:5001/${project}/us-central1/${name}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(who ? { authorization: `Bearer ${who.idToken}` } : {}),
    },
    body: JSON.stringify({ data }),
  });
  const body = await res.json();
  if (body.error)
    throw Object.assign(new Error(`${name}: ${body.error.message}`), { app: body.error.details?.code });
  return body.result;
};
const until = async (what, get, ok, ms = 30_000) => {
  const from = Date.now();
  for (;;) {
    const value = await get();
    if (ok(value)) {
      console.log(`  ${what} after ${((Date.now() - from) / 1000).toFixed(1)}s`);
      return value;
    }
    if (Date.now() - from > ms)
      throw new Error(`Gave up waiting: ${what}. Last seen: ${JSON.stringify(value)}`);
    await sleep(200);
  }
};
const callDoc = (id) => async () => (await db.doc(`calls/${id}`).get()).data();
const everyDay = Object.fromEntries(
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, [{ start: '00:00', end: '24:00' }]]),
);

const join = async (name) => {
  const who = await signUp();
  await call(who, 'completeOnboarding', {
    displayName: name,
    photoURL: null,
    timeZone: 'America/New_York',
    availability: everyDay,
    isAdultConfirmed: true,
  });
  await call(who, 'registerDevice', {
    deviceId: `${name}-device`,
    platform: 'web',
    pushKind: 'local',
    pushToken: `${name}-${who.uid}`,
    alertToken: null,
  });
  return { ...who, deviceId: `${name}-device` };
};
const answer = (who, callId) => call(who, 'answerCall', { callId, deviceId: who.deviceId });

console.log('Two people sign up and become friends');
const [ann, bob] = [await join('Annie'), await join('Bobby')];
await assert.rejects(call(null, 'createInvite'), (e) => e.app === 'signedOut');
const { code } = await call(ann, 'createInvite');
assert.equal((await call(null, 'previewInvite', { code })).displayName, 'Annie');
assert.equal((await call(bob, 'redeemInvite', { code })).status, 'pending');
await call(ann, 'respondToFriendRequest', { friendUid: bob.uid, accept: true });

console.log('Both answer, both extend, one hangs up');
let { callId } = await call(ann, 'devRingMe', { friendUid: bob.uid, friend: 'none' });
assert.equal(
  (await db.collection(`devOutbox/${bob.uid}/pushes`).where('type', '==', 'incomingCall').get()).size,
  1,
);
await Promise.all([answer(ann, callId), answer(bob, callId)]);
for (const p of [ann, bob]) await call(p, 'markConnected', { callId });
await until('prompt', callDoc(callId), (c) => c.status === 'active' && Date.now() >= c.promptAt);
for (const p of [ann, bob]) await call(p, 'voteExtend', { callId });
assert.equal((await callDoc(callId)()).extended, true);
await call(ann, 'hangUp', { callId });
assert.equal((await callDoc(callId)()).status, 'ended');

console.log('Nobody acts: a timer ends it, with no devTick');
({ callId } = await call(ann, 'devRingMe', { friendUid: bob.uid, friend: 'none' }));
await until('missed', callDoc(callId), (c) => c.status === 'missed', 20_000);

console.log('One answers, then tries someone else, and nobody is free');
({ callId } = await call(ann, 'devRingMe', { friendUid: bob.uid, friend: 'none' }));
await answer(ann, callId);
await until('missed', callDoc(callId), (c) => c.status === 'missed', 20_000);
await assert.rejects(
  call(ann, 'tryFallback', { callId, deviceId: ann.deviceId }),
  (e) => e.app === 'nobodyFree',
);

console.log('A demo friend picks up by themselves, and the call ends by itself');
await db.doc(`users/${bob.uid}`).update({ demo: true });
({ callId } = await call(ann, 'devRingMe', { friendUid: bob.uid, friend: 'answers' }));
await answer(ann, callId);
await until('connecting', callDoc(callId), (c) => c.status === 'connecting');
await call(ann, 'markConnected', { callId });
await until('active', callDoc(callId), (c) => c.status === 'active');
const ended = await until('ended', callDoc(callId), (c) => c.status === 'ended');
assert.equal(ended.durationSeconds, 15);
assert.equal(ended.counted, true);

console.log('History, recap, a manual tick, and leaving');
await call(ann, 'devFillHistory');
await call(ann, 'devShowRecap');
await call(null, 'devTick');
for (const p of [ann, bob]) await call(p, 'deleteAccount', { confirm: true });
assert.equal((await db.doc(`users/${ann.uid}`).get()).exists, false);
console.log('Smoke test passed');
process.exit(0);
