import type { Firestore } from 'firebase-admin/firestore';
import type { Functions } from 'firebase-admin/functions';
import { brand } from '@app/shared';
import type { PushSender, RoomService, TaskQueue } from '../core/ctx';
import { APNS_ORIGINS, ApnsClient } from './apns';
import { isEmulator, mustHave, type Env } from './env';
import { LocalPush, RealPush, type Fcm } from './push';
import { LiveKitRooms, LocalRooms } from './rooms';
import { CloudTasks, LocalTimers } from './tasks';

/** Local unless told otherwise. The local versions refuse to run outside the emulator. */
export const makePush = (env: Env, db: Firestore, fcm: () => Fcm, now: () => number): PushSender => {
  if (env.PUSH_MODE !== 'real') return new LocalPush(db, now, env);
  const key = {
    privateKey: mustHave(env, 'APNS_PRIVATE_KEY'),
    keyId: mustHave(env, 'APNS_KEY_ID'),
    teamId: mustHave(env, 'APNS_TEAM_ID'),
  };
  const origin = env.APNS_ENV === 'sandbox' ? APNS_ORIGINS.sandbox : APNS_ORIGINS.production;
  return new RealPush(new ApnsClient(key, origin, now), fcm(), env.APNS_BUNDLE_ID || brand.bundleId, now);
};

export const makeRooms = (env: Env): RoomService =>
  env.ROOMS_MODE === 'livekit'
    ? new LiveKitRooms({
        url: mustHave(env, 'LIVEKIT_URL'),
        apiKey: mustHave(env, 'LIVEKIT_API_KEY'),
        apiSecret: mustHave(env, 'LIVEKIT_API_SECRET'),
      })
    : new LocalRooms(env);

export const makeTasks = (
  env: Env,
  functions: () => Pick<Functions, 'taskQueue'>,
  fire: (callId: string) => Promise<unknown>,
  now: () => number,
): TaskQueue => (isEmulator(env) ? new LocalTimers(fire, now, env) : new CloudTasks(functions()));
