import { WEEKDAYS, type Availability, type Millis, type TimeWindow, type Weekday } from '@app/shared';
import { DateTime } from 'luxon';

export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** "18:00" as "6 pm", "18:30" as "6:30 pm". */
export const timeLabel = (hhmm: string): string => {
  if (hhmm === '24:00' || hhmm === '00:00') return 'midnight';
  if (hhmm === '12:00') return 'noon';
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};
export const windowLabel = (w: TimeWindow): string => `${timeLabel(w.start)} to ${timeLabel(w.end)}`;

export const DAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};
const same = (a: TimeWindow[], b: TimeWindow[]) => JSON.stringify(a) === JSON.stringify(b);
export const sameHours = (a: Availability, b: Availability): boolean => WEEKDAYS.every((d) => same(a[d], b[d]));

/** One line for Settings: "Every day, 6 pm to 9 pm". */
export const hoursSummary = (a: Availability): string => {
  const days = WEEKDAYS.filter((d) => a[d].length > 0);
  const first = days[0];
  if (!first) return 'No hours yet';
  const windows = a[first];
  if (!days.every((d) => same(a[d], windows))) return days.length === 7 ? 'Different hours each day' : `${days.length} ${days.length === 1 ? 'day' : 'days'} a week`;
  const which =
    days.length === 7 ? 'Every day'
    : days.length === 5 && !days.includes('sat') && !days.includes('sun') ? 'Weekdays'
    : days.length === 2 && days.includes('sat') && days.includes('sun') ? 'Weekends'
    : days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ');
  return `${which}, ${windows.map(windowLabel).join(' and ')}`;
};

/** "America/New_York" as "New York". */
export const zoneCity = (zone: string): string => (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
export const zoneTime = (zone: string, at: Millis): string => DateTime.fromMillis(at, { zone }).toFormat('h:mm a').toLowerCase();

/** m:ss, rounded up so it reads 5:00 at the start and 0:00 only at the end. */
export const clockLeft = (ms: number): string => clock(Math.ceil(Math.max(0, ms) / 1000));
export const clockSoFar = (ms: number): string => clock(Math.floor(Math.max(0, ms) / 1000));
const clock = (seconds: number): string => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
export const spokenLeft = (ms: number): string => {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', s || !m ? `${s} ${s === 1 ? 'second' : 'seconds'}` : ''].filter(Boolean).join(' ') + ' left';
};

/** "Yesterday", "Tuesday", and further back "Tuesday, December 22". */
export const dayName = (date: string, now: Millis, zone: string): string => {
  const today = DateTime.fromISO(DateTime.fromMillis(now, { zone }).toISODate() ?? '', { zone: 'utc' });
  const day = DateTime.fromISO(date, { zone: 'utc' });
  const ago = Math.round(today.diff(day, 'days').days);
  return ago === 1 ? 'Yesterday' : day.toFormat(ago < 7 ? 'cccc' : 'cccc, LLLL d');
};

export const monthName = (month: string): string => DateTime.fromISO(`${month}-01`).toFormat('LLLL');
export const resumeTime = (at: Millis, zone: string, now: Millis): string => {
  const dt = DateTime.fromMillis(at, { zone });
  // A weekday alone could mean this week or next.
  return `${dt.toFormat(at - now > 6 * 86_400_000 ? 'cccc, LLLL d' : 'cccc')} at ${dt.toFormat('h:mm a').toLowerCase()}`;
};
