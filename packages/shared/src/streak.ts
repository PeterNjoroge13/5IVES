import { DateTime } from 'luxon';
import type { FriendshipDoc, Millis } from './types';

export const isoWeek = (at: Millis, zone: string): string =>
  DateTime.fromMillis(at, { zone }).toFormat("kkkk-'W'WW");

export const nextWeek = (week: string): string =>
  DateTime.fromISO(week, { zone: 'utc' }).plus({ weeks: 1 }).toFormat("kkkk-'W'WW");

type Streak = Pick<FriendshipDoc, 'weekStreak' | 'lastStreakWeek'>;

/**
 * Two friends can be in different calendar weeks at the same instant. The call counts for whichever
 * week helps them, so a Sunday evening call never breaks a streak because of time zones. That means
 * moving forward whenever possible: the friend who is already on Monday may not talk again that week.
 */
export const advanceStreak = (s: Streak, at: Millis, zones: [string, string]): Streak => {
  const weeks = [...new Set(zones.map((z) => isoWeek(at, z)))].sort();
  const last = s.lastStreakWeek;
  if (last && weeks.includes(nextWeek(last))) return { weekStreak: s.weekStreak + 1, lastStreakWeek: nextWeek(last) };
  if (last && weeks.includes(last)) return { weekStreak: Math.max(1, s.weekStreak), lastStreakWeek: last };
  // An event that arrives very late must not wipe out a newer streak.
  const latest = weeks[weeks.length - 1] as string;
  if (last && latest < last) return { ...s };
  return { weekStreak: 1, lastStreakWeek: latest };
};

/** What to show: a streak stays alive through the week after the last call. */
export const visibleStreak = (s: Streak, now: Millis, zone: string): number => {
  if (!s.lastStreakWeek) return 0;
  return isoWeek(now, zone) <= nextWeek(s.lastStreakWeek) ? s.weekStreak : 0;
};
