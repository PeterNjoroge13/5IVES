import { randomBytes } from 'node:crypto';
import { everyDay, localDate, sortPair, type UserDoc } from '@app/shared';
import { deleteAccount } from './account';
import type { Ctx } from './ctx';
import { at } from './db';
import { AppError } from './errors';
import { DAY, MINUTE } from './limits';
import { PRACTICE, REVIEWER } from './practice';
import { saveRing } from './rings';

/** How long after signing in the ring comes. Rings go out once a minute, so it's one to two minutes. */
const SOON_MS = MINUTE;

/** Plans today's ring with the practice friend. Does nothing if today already had one. */
export const planReviewRing = async (ctx: Ctx, uid: string): Promise<boolean> => {
  const friend = PRACTICE + uid.slice(REVIEWER.length);
  const r = at(ctx.db);
  const [me, them] = await Promise.all([r.user(uid).get(), r.user(friend).get()]);
  const a = me.data();
  const b = them.data();
  if (!a || !b) return false;
  const scheduledFor = ctx.now() + SOON_MS;
  return saveRing(ctx, {
    members: [uid, friend],
    scheduledFor,
    localDates: [localDate(scheduledFor, a.timeZone), localDate(scheduledFor, b.timeZone)],
  });
};

export interface ReviewLogin {
  email: string;
  password: string;
}
const NAMES = ['First', 'Second'] as const;

/** Makes two reviewers who are friends, each with a practice friend. Replaces any made before. */
export const openReviewAccounts = async (ctx: Ctx, days: number, domain: string): Promise<{ until: number; logins: ReviewLogin[] }> => {
  if (!(days >= 1 && days <= 90)) throw new AppError('invalid', 'Choose 1 to 90 days.');
  await closeReviewAccounts(ctx);
  const until = ctx.now() + days * DAY;
  const r = at(ctx.db);
  const logins: ReviewLogin[] = [];
  const person = (displayName: string, hasDevice: boolean): UserDoc => ({
    displayName,
    photoURL: null,
    timeZone: 'America/Los_Angeles',
    createdAt: ctx.now(),
    availability: everyDay('00:00', '24:00'),
    ringsPaused: false,
    pausedUntil: null,
    skipDate: null,
    onboardingComplete: true,
    isAdultConfirmed: true,
    hasDevice,
    notificationsEnabled: true,
    plan: 'free',
    findByUsername: false,
    findByPhone: false,
    inFeed: false,
  });
  const ids: string[] = [];
  for (const [i, name] of NAMES.entries()) {
    const id = randomBytes(6).toString('hex');
    const uid = REVIEWER + id;
    const friend = PRACTICE + id;
    ids.push(uid);
    const login = { email: `review${i + 1}-${id}@${domain}`, password: randomBytes(15).toString('base64url') };
    await ctx.auth.createUser({ uid, ...login, displayName: `${name} Reviewer` });
    await ctx.auth.setCustomUserClaims(uid, { reviewUntil: until });
    const people: [string, UserDoc][] = [
      [uid, person(`${name} Reviewer`, false)],
      // Nobody signs in as them, and there is no phone. This only says that they can be rung.
      [friend, person('Practice Friend', true)],
    ];
    for (const [who, doc] of people) {
      await r.user(who).set(doc);
      await r.profile(who).set({ displayName: doc.displayName, photoURL: null });
    }
    logins.push(login);
  }
  const [a, b] = ids as [string, string];
  const pairs: [string, string][] = [[a, PRACTICE + a.slice(REVIEWER.length)], [b, PRACTICE + b.slice(REVIEWER.length)], [a, b]];
  for (const [x, y] of pairs)
    await r.friendship(x, y).set({
      members: sortPair(x, y),
      status: 'accepted',
      requestedBy: x,
      createdAt: ctx.now(),
      lastTalkedAt: null,
      totalCalls: 0,
      totalSeconds: 0,
      weekStreak: 0,
      lastStreakWeek: null,
    });
  return { until, logins };
};

/** Deletes every review and practice account, and with them the passwords. */
export const closeReviewAccounts = async (ctx: Ctx): Promise<number> => {
  const byPrefix = async (prefix: string) =>
    (await ctx.db.collection('publicProfiles').orderBy('__name__').startAt(prefix).endAt(`${prefix}~`).get()).docs.map((d) => d.id);
  const all = [...(await byPrefix(REVIEWER)), ...(await byPrefix(PRACTICE))];
  for (const uid of all) await deleteAccount(ctx, uid);
  return all.length;
};
