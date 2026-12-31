import { DateTime } from 'luxon';
import type { Millis } from './types';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "3 weeks since you talked". Counted in local calendar days, so last night reads as yesterday. */
export const sinceTalked = (lastTalkedAt: Millis | null, now: Millis, zone: string): string => {
  if (lastTalkedAt === null) return "You haven't talked yet";
  const day = (t: Millis) => DateTime.fromMillis(t, { zone }).startOf('day');
  const days = Math.max(0, Math.round(day(now).diff(day(lastTalkedAt), 'days').days));
  if (days === 0) return 'You talked today';
  if (days === 1) return 'You talked yesterday';
  if (days < 14) return `${days} days since you talked`;
  if (days < 60) return `${plural(Math.floor(days / 7), 'week')} since you talked`;
  if (days < 365) return `${plural(Math.floor(days / 30), 'month')} since you talked`;
  return 'Over a year since you talked';
};

export const talkedFor = (seconds: number): string => {
  if (seconds < 60) return 'less than a minute';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return plural(minutes, 'minute');
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${plural(h, 'hour')} ${plural(m, 'minute')}` : plural(h, 'hour');
};
