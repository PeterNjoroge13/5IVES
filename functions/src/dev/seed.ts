import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { everyDay, previousMonth, readPhone, sortPair, type FriendshipDoc, type UserDoc } from '@app/shared';
import type { Ctx } from '../core/ctx';
import { at } from '../core/db';
import { makeRecap } from '../core/recaps';
import { LocalPhones } from '../services/phones';
import { pastCalls, type HistoryPerson } from './history';

export interface DemoPerson {
  uid: string;
  name: string;
  email: string;
  password: string;
  timeZone: string;
  username: string;
  phone?: string;
}

/** Who knows whom, by position in the list. The first person is the one to sign in as. */
const PAIRS: { a: number; b: number; everyDays: number; quietDays: number }[] = [
  { a: 0, b: 1, everyDays: 5, quietDays: 2 },
  { a: 0, b: 2, everyDays: 9, quietDays: 6 },
  { a: 0, b: 3, everyDays: 16, quietDays: 23 },
  { a: 0, b: 4, everyDays: 12, quietDays: 11 },
  { a: 1, b: 4, everyDays: 8, quietDays: 4 },
  { a: 2, b: 3, everyDays: 7, quietDays: 3 },
  { a: 1, b: 5, everyDays: 10, quietDays: 9 },
];
const PENDING = { from: 5, to: 0 };
const HISTORY_DAYS = 120;

/** Makes two people friends who have been talking for a while. Returns how many calls that made. */
export const addHistory = async (
  db: Firestore,
  x: HistoryPerson,
  y: HistoryPerson,
  habit: { everyDays: number; quietDays: number },
  now: number,
): Promise<number> => {
  const r = at(db);
  const past = pastCalls(x, y, { days: HISTORY_DAYS, ...habit }, now);
  const friendship: FriendshipDoc = {
    members: sortPair(x.uid, y.uid),
    status: 'accepted',
    requestedBy: x.uid,
    ...past.friendship,
  };
  const batch = db.batch();
  batch.set(r.friendship(x.uid, y.uid), friendship);
  for (const c of past.calls) batch.set(r.call(c.id), c.doc);
  await batch.commit();
  return past.calls.length;
};

/** A friend request from an hour ago. */
export const addRequest = async (db: Firestore, from: string, to: string, now: number): Promise<void> => {
  await at(db)
    .friendship(from, to)
    .set({
      members: sortPair(from, to),
      status: 'pending',
      requestedBy: from,
      createdAt: now - 3_600_000,
      lastTalkedAt: null,
      totalCalls: 0,
      totalSeconds: 0,
      weekStreak: 0,
      lastStreakWeek: null,
    });
};

/** Fills the emulators with people, friendships and past calls. Running it again starts them afresh. */
export const seedDemo = async (
  db: Firestore,
  auth: Auth,
  people: DemoPerson[],
  now: number,
): Promise<{ calls: number }> => {
  const r = at(db);
  const person = (i: number): DemoPerson => {
    const p = people[i];
    if (!p) throw new Error(`There is no demo person number ${i}`);
    return p;
  };
  const started = now - (HISTORY_DAYS + 10) * 86_400_000;

  for (const p of people) {
    const login = { email: p.email, password: p.password, displayName: p.name, emailVerified: true };
    await auth.updateUser(p.uid, login).catch((e: { code?: string }) => {
      if (e.code !== 'auth/user-not-found') throw e;
      return auth.createUser({ uid: p.uid, ...login });
    });
    const user: UserDoc = {
      displayName: p.name,
      photoURL: null,
      timeZone: p.timeZone,
      createdAt: started,
      // Generous hours, so people on four continents overlap for a good part of the day.
      availability: everyDay('07:00', '24:00'),
      ringsPaused: false,
      pausedUntil: null,
      skipDate: null,
      onboardingComplete: true,
      isAdultConfirmed: true,
      hasDevice: false,
      demo: true,
      notificationsEnabled: true,
      plan: 'free',
      username: p.username,
      ...(p.phone && { phone: { end: p.phone.slice(-2), country: readPhone(p.phone)?.country ?? 'US' } }),
    };
    await r.user(p.uid).set(user);
    await r.profile(p.uid).set({ displayName: p.name, photoURL: null, username: p.username });
    await r.username(p.username).set({ uid: p.uid, releasedAt: null });
    if (p.phone) await r.phone(new LocalPhones().id(p.phone)).set({ uid: p.uid, checkedAt: started });
  }

  let calls = 0;
  for (const { a, b, ...habit } of PAIRS) calls += await addHistory(db, person(a), person(b), habit, now);
  await addRequest(db, person(PENDING.from).uid, person(PENDING.to).uid, now);

  for (const p of people) {
    const month = previousMonth(now, p.timeZone);
    await r.recap(p.uid, month).delete();
    await makeRecap({ db, now: () => now } as Ctx, p.uid, p.timeZone, month);
  }
  return { calls };
};
