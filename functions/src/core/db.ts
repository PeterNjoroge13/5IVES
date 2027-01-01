import { createHash, randomBytes } from 'node:crypto';
import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore';
import {
  isOver,
  pairId,
  recapId,
  slotId,
  type CallDoc,
  type CallPrivateDoc,
  type DeclineDoc,
  type DailySlotDoc,
  type DeviceDoc,
  type FriendPrefDoc,
  type FriendshipDoc,
  type Frequency,
  type InviteDoc,
  type MyCallState,
  type PairStatsDoc,
  type PhoneDoc,
  type PublicProfile,
  type RecapDoc,
  type ScheduledRingDoc,
  type UserDoc,
  type UsernameDoc,
} from '@app/shared';
import type { Ctx, Device } from './ctx';

const doc = <T>(db: Firestore, path: string) => db.doc(path) as DocumentReference<T>;

/** blocks/{blocker_blocked}: server only. */
export interface BlockDoc {
  blocker: string;
  blocked: string;
  createdAt: number;
}

/** Every document path in one place. */
export const at = (db: Firestore) => ({
  user: (uid: string) => doc<UserDoc>(db, `users/${uid}`),
  profile: (uid: string) => doc<PublicProfile>(db, `publicProfiles/${uid}`),
  device: (uid: string, id: string) => doc<DeviceDoc>(db, `users/${uid}/devices/${id}`),
  myCall: (uid: string) => doc<MyCallState>(db, `users/${uid}/state/call`),
  friendship: (a: string, b: string) => doc<FriendshipDoc>(db, `friendships/${pairId(a, b)}`),
  pairStats: (a: string, b: string) => doc<PairStatsDoc>(db, `pairStats/${pairId(a, b)}`),
  pref: (uid: string, friend: string) => doc<FriendPrefDoc>(db, `friendPrefs/${uid}/friends/${friend}`),
  username: (name: string) => doc<UsernameDoc>(db, `usernames/${name}`),
  phone: (id: string) => doc<PhoneDoc>(db, `phones/${id}`),
  decline: (by: string, from: string) => doc<DeclineDoc>(db, `declines/${by}_${from}`),
  invite: (code: string) => doc<InviteDoc>(db, `invites/${code}`),
  ring: (id: string) => doc<ScheduledRingDoc>(db, `scheduledRings/${id}`),
  slot: (uid: string, date: string) => doc<DailySlotDoc>(db, `dailySlots/${slotId(uid, date)}`),
  call: (id: string) => doc<CallDoc>(db, `calls/${id}`),
  part: (id: string, uid: string) => doc<CallPrivateDoc>(db, `calls/${id}/private/${uid}`),
  recap: (uid: string, month: string) => doc<RecapDoc>(db, `recaps/${recapId(uid, month)}`),
  block: (blocker: string, blocked: string) => doc<BlockDoc>(db, `blocks/${blocker}_${blocked}`),
});

export const newId = (): string => randomBytes(16).toString('hex');

/** The same people on the same dates always get the same ID, and it names nobody. */
export const ringIdFor = (members: [string, string], localDates: [string, string]): string =>
  createHash('sha256')
    .update(JSON.stringify([localDates, members]))
    .digest('hex')
    .slice(0, 40);

export const devicesOf = async (ctx: Ctx, uid: string): Promise<Device[]> => {
  const snap = await ctx.db.collection(`users/${uid}/devices`).get();
  return snap.docs.map((d) => ({ ...(d.data() as DeviceDoc), uid, deviceId: d.id }));
};

/** Can a call get to this person at all? Demo people count without a device, in the emulator only. */
export const isReachable = (ctx: Ctx, u: Pick<UserDoc, 'hasDevice' | 'demo'>): boolean =>
  u.hasDevice || (ctx.isLocal && u.demo === true);

/** Everything that decides whether two people may be rung together, read inside a transaction. */
export interface PairFacts {
  friendship: FriendshipDoc | null;
  users: [UserDoc | null, UserDoc | null];
  prefs: [Frequency, Frequency];
  blocked: boolean;
  busy: [boolean, boolean];
}

/** A leftover state document from a finished call must not make someone look busy forever. */
export const isBusy = async (ctx: Ctx, tx: Transaction, uid: string): Promise<boolean> => {
  const r = at(ctx.db);
  const mine = (await tx.get(r.myCall(uid))).data();
  if (!mine) return false;
  const call = (await tx.get(r.call(mine.callId))).data();
  return call !== undefined && !isOver(call);
};

export const readPair = async (ctx: Ctx, tx: Transaction, a: string, b: string): Promise<PairFacts> => {
  const r = at(ctx.db);
  const [friendship, userA, userB, prefA, prefB, blockA, blockB, busyA, busyB] = await Promise.all([
    tx.get(r.friendship(a, b)),
    tx.get(r.user(a)),
    tx.get(r.user(b)),
    tx.get(r.pref(a, b)),
    tx.get(r.pref(b, a)),
    tx.get(r.block(a, b)),
    tx.get(r.block(b, a)),
    isBusy(ctx, tx, a),
    isBusy(ctx, tx, b),
  ]);
  return {
    friendship: friendship.data() ?? null,
    users: [userA.data() ?? null, userB.data() ?? null],
    prefs: [prefA.data()?.frequency ?? 'normal', prefB.data()?.frequency ?? 'normal'],
    blocked: blockA.exists || blockB.exists,
    busy: [busyA, busyB],
  };
};

export const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Runs every item. One that fails is logged and never stops the others. */
export const eachSafely = async <T>(
  what: string,
  items: T[],
  run: (item: T) => Promise<unknown>,
): Promise<void> => {
  for (const group of chunks(items, 20)) {
    const results = await Promise.allSettled(group.map(run));
    for (const r of results)
      if (r.status === 'rejected') console.error(`${what} failed for one item`, r.reason);
  }
};
