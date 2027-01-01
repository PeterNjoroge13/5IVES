import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type CollectionReference, type DocumentReference } from 'firebase-admin/firestore';
import {
  everyDay,
  REAL_TIMING,
  sortPair,
  type AppErrorCode,
  type CallDoc,
  type CallPrivateDoc,
  type Frequency,
  type FriendshipDoc,
  type UserDoc,
} from '@app/shared';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { expect } from 'vitest';
import type { Ctx, Device, PushResult } from '../../src/core/ctx';
import { at } from '../../src/core/db';

export const RULES = readFileSync(new URL('../../../firestore.rules', import.meta.url), 'utf8');
/** A Wednesday, early evening in UTC. */
export const START = Date.UTC(2027, 0, 13, 18, 0, 0);
export const ALWAYS = everyDay('00:00', '24:00');
export const DEVICE = 'device-main';

export interface Sent {
  type: 'incomingCall' | 'stopRinging' | 'note';
  uid: string;
  deviceId: string;
  payload: Record<string, unknown>;
}

/** Each test file gets its own project, so files can share one emulator without meeting each other. */
export const makeWorld = (name: string, over: Partial<Ctx> = {}) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST)
    throw new Error('Run these with: npm run test:emulators');
  const projectId = `demo-test-${name}`;
  const app = initializeApp({ projectId }, projectId);
  const db = getFirestore(app);
  const auth = getAuth(app);
  const clock = { now: START };
  const sent: Sent[] = [];
  const closed: string[] = [];
  const texts: string[] = [];
  const wakes: { callId: string; at: number }[] = [];
  const gone = new Set<string>();
  const record =
    (type: Sent['type']) =>
    async (devices: Device[], payload: object): Promise<PushResult> => {
      for (const d of devices) sent.push({ type, uid: d.uid, deviceId: d.deviceId, payload: { ...payload } });
      return {
        goneDevices: devices.filter((d) => gone.has(d.pushToken)).map((d) => d.deviceId),
        goneAlertTokens: [],
      };
    };
  const ctx: Ctx = {
    db,
    auth,
    now: () => clock.now,
    rng: Math.random,
    push: { incomingCall: record('incomingCall'), stopRinging: record('stopRinging'), note: record('note') },
    rooms: {
      kind: 'local',
      ticket: async (roomName, uid) => ({ token: `t.${roomName}.${uid}`, url: null, roomName }),
      close: async (room) => void closed.push(room),
      isStillThere: async () => false,
    },
    tasks: { wakeAt: async (callId, when) => void wakes.push({ callId, at: when }) },
    phones: {
      id: (n) => `id-of-${createHash('sha256').update(n).digest('hex').slice(0, 12)}`,
      sendCode: async (n) => (texts.push(n), true),
      checkCode: async (_, code) => code === '123456',
      textsPerDay: 12,
    },
    timing: async () => REAL_TIMING,
    isLocal: false,
    webOrigin: 'https://example.com',
    ...over,
  };
  const r = at(db);

  const addUser = async (uid: string, o: Partial<UserDoc> = {}) => {
    const user: UserDoc = {
      displayName: `Name of ${uid}`,
      photoURL: null,
      timeZone: 'UTC',
      createdAt: START,
      availability: ALWAYS,
      ringsPaused: false,
      pausedUntil: null,
      skipDate: null,
      onboardingComplete: true,
      isAdultConfirmed: true,
      hasDevice: true,
      notificationsEnabled: true,
      plan: 'free',
      ...o,
    };
    await r.user(uid).set(user);
    await r.profile(uid).set({ displayName: user.displayName, photoURL: user.photoURL });
    if (user.hasDevice) await addDevice(uid, DEVICE);
  };
  const addDevice = (uid: string, deviceId: string) =>
    r
      .device(uid, deviceId)
      .set({
        platform: 'ios',
        pushToken: `${uid}-${deviceId}`,
        pushKind: 'apnsVoip',
        alertToken: null,
        updatedAt: START,
      });
  const befriend = (a: string, b: string, o: Partial<FriendshipDoc> = {}) =>
    r.friendship(a, b).set({
      members: sortPair(a, b),
      status: 'accepted',
      requestedBy: a,
      createdAt: START,
      lastTalkedAt: null,
      totalCalls: 0,
      totalSeconds: 0,
      weekStreak: 0,
      lastStreakWeek: null,
      ...o,
    });
  const prefer = (a: string, b: string, frequency: Frequency) => r.pref(a, b).set({ frequency });

  return {
    projectId,
    ctx,
    db,
    auth,
    clock,
    sent,
    closed,
    texts,
    wakes,
    gone,
    r,
    addUser,
    addDevice,
    befriend,
    prefer,
    call: async (id: string) => (await r.call(id).get()).data() as CallDoc,
    part: async (id: string, uid: string) => (await r.part(id, uid).get()).data() as CallPrivateDoc,
    count: async (collection: string) => (await db.collection(collection).get()).size,
    pushes: (type: Sent['type'], uid?: string) =>
      sent.filter((s) => s.type === type && (!uid || s.uid === uid)),
    clear: async () => {
      const res = await fetch(
        `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
        { method: 'DELETE' },
      );
      if (!res.ok) throw new Error(`Could not clear the emulator: ${res.status}`);
      clock.now = START;
      for (const list of [sent, closed, wakes, texts]) list.length = 0;
      gone.clear();
    },
    close: () => deleteApp(app),
  };
};
export type World = ReturnType<typeof makeWorld>;

export const rulesFor = (projectId: string) => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST as string).split(':');
  return initializeTestEnvironment({ projectId, firestore: { rules: RULES, host, port: Number(port) } });
};

/** Every document there is, including ones under parents that don't exist. */
export const everything = async (
  world: World,
): Promise<{ path: string; data: unknown; updateTime: string }[]> => {
  const out: { path: string; data: unknown; updateTime: string }[] = [];
  const visitCollection = async (c: CollectionReference): Promise<void> => {
    await Promise.all((await c.listDocuments()).map(visitDoc));
  };
  const visitDoc = async (d: DocumentReference): Promise<void> => {
    const snap = await d.get();
    if (snap.exists)
      out.push({
        path: d.path,
        data: snap.data(),
        updateTime: `${snap.updateTime?.seconds}.${snap.updateTime?.nanoseconds}`,
      });
    await Promise.all((await d.listCollections()).map(visitCollection));
  };
  await Promise.all((await world.db.listCollections()).map(visitCollection));
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
};

export const expectError = async (p: Promise<unknown>, code: AppErrorCode): Promise<string> => {
  const e = await p.then(
    () => null,
    (x: unknown) => x as { code: string; message: string },
  );
  expect(e?.code).toBe(code);
  return e?.message ?? '';
};
