import { DateTime } from 'luxon';
import type { Rhythm } from './types';

/** Days that must pass after one five before the next, for people who want fewer. */
const QUIET_DAYS: Record<Rhythm, number> = { daily: 0, some: 2, weekly: 4 };
const DAYS_IN_VIEW = 7;

/** How far back and ahead a day's neighbors matter. */
export const RHYTHM_REACH_DAYS = DAYS_IN_VIEW;

const dayNumber = (date: string): number => Math.round(DateTime.fromISO(date, { zone: 'utc' }).toMillis() / 86_400_000);

/** The same answer every time for one person and one date, so planning every 15 minutes can't slowly wear it down. */
const oneInThree = (uid: string, date: string): boolean => {
  let h = 2166136261;
  for (const ch of `${uid}|${date}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 16) ^ (h & 0xffff)) % 3 === 0;
};

/**
 * May this person get a five on this date, given the other dates they have one? "About once a week" picks
 * its day at random. Always allowing the first free day would settle on the same weekday every week.
 */
export const rhythmAllows = (rhythm: Rhythm | undefined, uid: string, date: string, taken: readonly string[]): boolean => {
  const r = rhythm ?? 'daily';
  if (r === 'daily') return true;
  const day = dayNumber(date);
  const apart = taken.map((t) => Math.abs(dayNumber(t) - day)).filter((n) => n > 0);
  const nearest = Math.min(Infinity, ...apart);
  if (nearest <= QUIET_DAYS[r]) return false;
  return r !== 'weekly' || nearest > DAYS_IN_VIEW - 1 || oneInThree(uid, date);
};
