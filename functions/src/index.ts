import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getFunctions } from 'firebase-admin/functions';
import { getMessaging } from 'firebase-admin/messaging';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onTaskDispatched } from 'firebase-functions/v2/tasks';
import { defineSecret } from 'firebase-functions/params';
import { brand, REAL_TIMING, type ApiName } from '@app/shared';
import { sweepCalls, tickCall } from './core/calls';
import type { Ctx } from './core/ctx';
import { makeRecaps } from './core/recaps';
import { dispatchDue, planAll } from './core/rings';
import { endSuspendedCalls } from './core/safety';
import { mayUse } from './core/practice';
import { beat, tidy } from './core/upkeep';
import { localTiming } from './dev/dev';
import { runDemoFriends } from './dev/demoFriends';
import { invoke, type DevName } from './invoke';
import { makePhones, makePush, makeRooms, makeTasks } from './services';
import { mustHave } from './services/env';
import { handleWebhook, readWebhook } from './services/webhook';

const inEmulator = process.env.FUNCTIONS_EMULATOR === 'true';

// Attaching these in the emulator would send it looking for a real Google Cloud project.
const secrets = inEmulator
  ? []
  : [
      'APNS_PRIVATE_KEY',
      'LIVEKIT_API_KEY',
      'LIVEKIT_API_SECRET',
      // Only asked for once texts are turned on.
      ...(process.env.TEXTS_MODE === 'twilio' ? ['TWILIO_AUTH_TOKEN', 'PHONE_KEY'] : []),
    ].map((name) => defineSecret(name));
setGlobalOptions({ region: 'us-central1', maxInstances: 20, secrets });

initializeApp();

let ctx: Ctx | null = null;
/** Made on first use, so a missing setting shows up as a clear log line and not as a failed deploy. */
const getCtx = (): Ctx => {
  if (ctx) return ctx;
  const db = getFirestore();
  const now = () => Date.now();
  const made: Ctx = {
    db,
    auth: getAuth(),
    now,
    rng: Math.random,
    push: makePush(process.env, db, () => getMessaging(), now),
    rooms: makeRooms(process.env),
    tasks: makeTasks(
      process.env,
      () => getFunctions(),
      (callId) => tickCall(made, callId),
      now,
    ),
    phones: makePhones(process.env),
    timing: () => (inEmulator ? localTiming(made) : Promise.resolve(REAL_TIMING)),
    isLocal: inEmulator,
    webOrigin: process.env.WEB_ORIGIN || brand.webOrigin,
    onLocalCall: inEmulator
      ? (callId) =>
          void runDemoFriends(made, callId).catch((e) => console.error('A demo friend got stuck', e))
      : undefined,
  };
  ctx = made;
  return made;
};

const callable = (name: ApiName | DevName) =>
  onCall((r) => {
    // The demo people sign in with passwords, so this can't hold in the emulator.
    if (r.auth && !inEmulator && !mayUse(r.auth, Date.now())) throw new HttpsError('permission-denied', 'This sign-in no longer works.', { code: 'closed' });
    return invoke(getCtx, name, r.auth?.uid ?? null, r.data, r.rawRequest.ip);
  });

export const completeOnboarding = callable('completeOnboarding');
export const updateProfile = callable('updateProfile');
export const updateAvailability = callable('updateAvailability');
export const checkUsername = callable('checkUsername');
export const setUsername = callable('setUsername');
export const setFindable = callable('setFindable');
export const startPhone = callable('startPhone');
export const confirmPhone = callable('confirmPhone');
export const removePhone = callable('removePhone');
export const findPerson = callable('findPerson');
export const matchContacts = callable('matchContacts');
export const requestFriend = callable('requestFriend');
export const setRhythm = callable('setRhythm');
export const setPaused = callable('setPaused');
export const skipToday = callable('skipToday');
export const createInvite = callable('createInvite');
export const previewInvite = callable('previewInvite');
export const redeemInvite = callable('redeemInvite');
export const respondToFriendRequest = callable('respondToFriendRequest');
export const removeFriend = callable('removeFriend');
export const setFriendFrequency = callable('setFriendFrequency');
export const setFriendNote = callable('setFriendNote');
export const setInFeed = callable('setInFeed');
export const getFeed = callable('getFeed');
export const getSharedHours = callable('getSharedHours');
export const registerDevice = callable('registerDevice');
export const unregisterDevice = callable('unregisterDevice');
export const answerCall = callable('answerCall');
export const declineCall = callable('declineCall');
export const markConnected = callable('markConnected');
export const voteExtend = callable('voteExtend');
export const nextStarter = callable('nextStarter');
export const hangUp = callable('hangUp');
export const tryFallback = callable('tryFallback');
export const startCallback = callable('startCallback');
export const blockUser = callable('blockUser');
export const unblockUser = callable('unblockUser');
export const listBlocked = callable('listBlocked');
export const reportUser = callable('reportUser');
export const exportMyData = callable('exportMyData');
export const reportProblem = callable('reportProblem');
export const deleteAccount = callable('deleteAccount');

// Planning reads everyone, so it gets more time and memory than the rest.
export const planJob = onSchedule({ schedule: 'every 15 minutes', timeoutSeconds: 300, memory: '512MiB' }, async () => {
  const c = getCtx();
  await planAll(c);
  await beat(c, 'plan');
});
export const minuteJob = onSchedule('every 1 minutes', async () => {
  const c = getCtx();
  // Each part runs even if another fails.
  const results = await Promise.allSettled([dispatchDue(c), sweepCalls(c), endSuspendedCalls(c)]);
  for (const r of results)
    if (r.status === 'rejected') console.error('Part of the minute job failed', r.reason);
  if (results.every((r) => r.status === 'fulfilled')) await beat(c, 'minute');
});
/** Two hourly jobs in one, because Google charges for each schedule after the third. */
export const recapJob = onSchedule({ schedule: 'every 1 hours', timeoutSeconds: 300, memory: '512MiB' }, async () => {
  const c = getCtx();
  const results = await Promise.allSettled([makeRecaps(c), tidy(c)]);
  for (const r of results)
    if (r.status === 'rejected') console.error('Part of the hourly job failed', r.reason);
  if (results.every((r) => r.status === 'fulfilled')) await beat(c, 'hour');
});

export const callTick = onTaskDispatched<{ callId: string }>(
  { retryConfig: { maxAttempts: 3, minBackoffSeconds: 1 }, rateLimits: { maxConcurrentDispatches: 500 } },
  (r) => tickCall(getCtx(), r.data.callId),
);

export const livekitWebhook = onRequest(async (req, res) => {
  const c = getCtx();
  if (c.rooms.kind !== 'livekit') {
    res.status(404).send('Not in use');
    return;
  }
  let event;
  try {
    event = await readWebhook(
      req.rawBody.toString('utf8'),
      req.get('Authorization'),
      mustHave(process.env, 'LIVEKIT_API_KEY'),
      mustHave(process.env, 'LIVEKIT_API_SECRET'),
    );
  } catch {
    res.status(401).send('Bad signature');
    return;
  }
  // A failure here answers 500, and LiveKit tries again.
  await handleWebhook(c, event);
  res.status(200).send('ok');
});

// Emulator only. In a deploy these are undefined, so they don't exist, and invoke() refuses them too.
const devOnly = (name: DevName) => (inEmulator ? callable(name) : undefined);
export const devRingMe = devOnly('devRingMe');
export const devFillHistory = devOnly('devFillHistory');
export const devShowRecap = devOnly('devShowRecap');
export const devTick = devOnly('devTick');
