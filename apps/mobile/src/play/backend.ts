/**
 * The play version's server: the real server code from functions/, running inside the page on a made-up
 * database, with sample people. Nothing leaves the phone. Only built when EXPO_PUBLIC_PLAY is on.
 */
import { previousMonth, REAL_TIMING, type ApiName, type UserDoc } from '@app/shared';
import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { sweepCalls, tickCall } from '../../../../functions/src/core/calls';
import type { Ctx } from '../../../../functions/src/core/ctx';
import { at } from '../../../../functions/src/core/db';
import { makeRecap } from '../../../../functions/src/core/recaps';
import { dispatchDue, planAll } from '../../../../functions/src/core/rings';
import { devTick, localTiming } from '../../../../functions/src/dev/dev';
import { runDemoFriends } from '../../../../functions/src/dev/demoFriends';
import { addHistory, addRequest, seedDemo } from '../../../../functions/src/dev/seed';
import { invoke, type DevName } from '../../../../functions/src/invoke';
import { LocalPhones } from '../../../../functions/src/services/phones';
import { LocalPush } from '../../../../functions/src/services/push';
import { LocalTimers } from '../../../../functions/src/services/tasks';
import { demoPeople } from '../../../../scripts/demo-people.mjs';
import { env } from '../lib/env';
import { adminDb, Store } from './store';

if (!env.play) throw new Error('The play version was not asked for.');

/** Change the number whenever old saved data would no longer fit. */
const SAVED = 'fives-play-1';
const EMULATOR = { FUNCTIONS_EMULATOR: 'true' };
// Some stand-ins look here instead of being told.
Object.assign(process.env, EMULATOR);

export const store = new Store();
const db = adminDb(store) as unknown as Firestore;
const now = () => Date.now();

/* Accounts. The database holds them, so they are saved with everything else. */
const account = (uid: string) => db.doc(`accounts/${uid}`);
const known = async (uid: string) => {
  if (!(await account(uid).get()).exists) throw Object.assign(new Error('No such account'), { code: 'auth/user-not-found' });
  return { uid, providerData: [], metadata: {} };
};
const auth = {
  getUser: known,
  updateUser: known,
  createUser: ({ uid }: { uid: string }) => account(uid).set({ uid }),
  deleteUser: (uid: string) => account(uid).delete(),
  revokeRefreshTokens: async () => undefined,
} as unknown as Auth;

const ctx: Ctx = {
  db,
  auth,
  now,
  rng: Math.random,
  push: new LocalPush(db, now, EMULATOR),
  rooms: {
    kind: 'local',
    ticket: async (roomName) => ({ token: 'play', url: null, roomName }),
    close: async () => undefined,
    isStillThere: async () => false,
  },
  tasks: new LocalTimers((callId) => tickCall(ctx, callId), now, EMULATOR),
  phones: new LocalPhones(EMULATOR),
  timing: () => localTiming(ctx).catch(() => REAL_TIMING),
  isLocal: true,
  webOrigin: 'https://example.com',
  onLocalCall: (callId) => void runDemoFriends(ctx, callId).catch((e) => console.error('A sample friend got stuck', e)),
};

/* Who is holding the phone. */
let person: string | null = null;
const watchers = new Set<(uid: string | null) => void>();
export const whoIsHere = () => person;
export const setPerson = (uid: string | null): void => {
  person = uid;
  watchers.forEach((fn) => fn(uid));
  save();
};
export const onPerson = (fn: (uid: string | null) => void): (() => void) => {
  watchers.add(fn);
  void ready.then(() => watchers.has(fn) && fn(person));
  return () => void watchers.delete(fn);
};
export const addAccount = async (): Promise<string> => {
  const uid = `me-${Math.random().toString(36).slice(2, 10)}`;
  await account(uid).set({ uid });
  return uid;
};

/* Kept on the phone when the page is allowed to. If not, it starts afresh each time. */
let waiting: ReturnType<typeof setTimeout> | undefined;
const save = () => {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    try {
      localStorage.setItem(SAVED, JSON.stringify({ person, all: store.save((f) => f.startsWith('devOutbox/')) }));
    } catch {
      // Not allowed here, or full.
    }
  }, 300);
};
const load = (): boolean => {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as { person: string | null; all: string } | null;
    if (!saved) return false;
    store.load(saved.all);
    person = saved.person;
    return true;
  } catch {
    return false;
  }
};

const start = async () => {
  if (!load()) await seedDemo(db, auth, demoPeople, now());
  await devTick(ctx);
};
const ready = start().catch((e) => console.error('The play version could not start', e));
void ready.then(() => {
  store.watch(save);
  // The jobs Google would run. Only while the page is open.
  const often = (ms: number, job: () => Promise<unknown>) => setInterval(() => void job().catch((e) => console.error('A job failed', e)), ms);
  often(20_000, async () => {
    await dispatchDue(ctx);
    await sweepCalls(ctx);
  });
  often(15 * 60_000, () => planAll(ctx));
});

/** A new person gets four sample friends with some history, and one friend request. */
const giveFriends = async (uid: string) => {
  const me = (await at(db).user(uid).get()).data() as UserDoc;
  const t = now();
  for (const [i, everyDays, quietDays] of [[1, 5, 2], [2, 9, 6], [3, 16, 23], [4, 12, 11]] as const)
    await addHistory(db, { uid, timeZone: me.timeZone }, demoPeople[i] as { uid: string; timeZone: string }, { everyDays, quietDays }, t);
  await addRequest(db, 'demo-lena', uid, t);
  await makeRecap(ctx, uid, me.timeZone, previousMonth(t, me.timeZone));
  await planAll(ctx);
};

/** Sample people say yes after a moment. */
const acceptSoon = (me: string) =>
  setTimeout(() => {
    void (async () => {
      const asked = await db.collection('friendships').where('requestedBy', '==', me).where('status', '==', 'pending').get();
      for (const d of asked.docs) {
        const them = (d.data().members as string[]).find((m) => m !== me);
        if (them?.startsWith('demo-')) await invoke(() => ctx, 'respondToFriendRequest', them, { friendUid: me, accept: true });
      }
    })().catch((e) => console.error('A sample person could not answer', e));
  }, 4000);

/** Everything the app asks the server for. */
export const ask = async (name: string, input: unknown): Promise<unknown> => {
  await ready;
  if (name === 'playStartOver') {
    setPerson(null);
    store.clear();
    await seedDemo(db, auth, demoPeople, now());
    await planAll(ctx);
    return { ok: true };
  }
  const me = person;
  const isNew = name === 'completeOnboarding' && me !== null && !(await at(db).user(me).get()).exists;
  const answer = await invoke(() => ctx, name as ApiName | DevName, me, input);
  if (isNew) await giveFriends(me);
  if (name === 'requestFriend' && me) acceptSoon(me);
  return answer === undefined ? undefined : (JSON.parse(JSON.stringify(answer)) as unknown);
};
