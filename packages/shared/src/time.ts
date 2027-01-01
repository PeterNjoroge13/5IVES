import { DateTime, IANAZone } from 'luxon';
import { WEEKDAYS, type Availability, type Millis, type TimeWindow, type UserDoc, type Weekday } from './types';

export interface Interval {
  start: Millis;
  end: Millis;
}

export const isValidTimeZone = (zone: string): boolean => IANAZone.isValidZone(zone);

export const localDate = (at: Millis, zone: string): string =>
  DateTime.fromMillis(at, { zone }).toFormat('yyyy-MM-dd');

export const addDays = (date: string, days: number): string =>
  DateTime.fromISO(date, { zone: 'utc' }).plus({ days }).toFormat('yyyy-MM-dd');

const weekdayOf = (dt: DateTime): Weekday => WEEKDAYS[dt.weekday - 1] as Weekday;

/** Minutes since local midnight. "24:00" is 1440. */
export const minutesOf = (hhmm: string): number => {
  const [h, m] = hhmm.split(':');
  return Number(h) * 60 + Number(m);
};
const crosses = (w: TimeWindow): boolean => minutesOf(w.end) <= minutesOf(w.start);

/**
 * The first instant at which a local clock reads this time. When clocks go back a time happens twice,
 * and Luxon would choose using today's date. When they go forward it may not happen at all, and the
 * answer is the moment of the change.
 */
export const firstInstantOf = (
  local: { year: number; month: number; day: number; hour?: number; minute?: number },
  zone: DateTime['zone'] | string,
): DateTime => {
  let dt = DateTime.fromObject(local, { zone });
  for (const other of dt.getPossibleOffsets()) if (other < dt) dt = other;
  if (dt.hour !== (local.hour ?? 0) || dt.minute !== (local.minute ?? 0)) {
    for (let p = dt.minus({ minutes: 1 }); p.offset === dt.offset; p = p.minus({ minutes: 1 })) dt = p;
  }
  return dt;
};

const atLocal = (day: DateTime, minutes: number): DateTime => {
  const base = minutes >= 1440 ? day.plus({ days: 1 }) : day;
  const m = minutes % 1440;
  return firstInstantOf(
    { year: base.year, month: base.month, day: base.day, hour: Math.floor(m / 60), minute: m % 60 },
    day.zone,
  );
};

const mergeIntervals = (list: Interval[]): Interval[] => {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
};

/** A person's chosen hours as real instants between `from` and `to`. */
export const availabilityIntervals = (
  availability: Availability,
  zone: string,
  from: Millis,
  to: Millis,
): Interval[] => {
  const out: Interval[] = [];
  // Start a day early: yesterday's window may still be running past midnight.
  let day = DateTime.fromMillis(from, { zone }).startOf('day').minus({ days: 1 });
  while (day.toMillis() < to) {
    for (const w of availability[weekdayOf(day)]) {
      const start = atLocal(day, minutesOf(w.start)).toMillis();
      const end = atLocal(crosses(w) ? day.plus({ days: 1 }) : day, minutesOf(w.end)).toMillis();
      const s = Math.max(start, from);
      const e = Math.min(end, to);
      if (e > s) out.push({ start: s, end: e });
    }
    day = day.plus({ days: 1 }).startOf('day');
  }
  return mergeIntervals(out);
};

export const intersect = (a: Interval[], b: Interval[]): Interval[] => {
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const x = a[i] as Interval;
    const y = b[j] as Interval;
    const start = Math.max(x.start, y.start);
    const end = Math.min(x.end, y.end);
    if (end > start) out.push({ start, end });
    if (x.end < y.end) i++;
    else j++;
  }
  return out;
};

/**
 * Does the clock on this person's wall read a time they chose? Deliberately independent of
 * availabilityIntervals, so a mistake in one can't cause a ring outside someone's hours.
 */
export const isWithinHours = (availability: Availability, zone: string, at: Millis): boolean => {
  const local = DateTime.fromMillis(at, { zone });
  const minute = local.hour * 60 + local.minute;
  const today = availability[weekdayOf(local)];
  const yesterday = availability[weekdayOf(local.startOf('day').minus({ hours: 12 }))];
  return (
    today.some((w) => minute >= minutesOf(w.start) && (crosses(w) || minute < minutesOf(w.end))) ||
    yesterday.some((w) => crosses(w) && minute < minutesOf(w.end))
  );
};

export const isPaused = (u: Pick<UserDoc, 'ringsPaused' | 'pausedUntil'>, at: Millis): boolean =>
  u.ringsPaused && (u.pausedUntil === null || at < u.pausedUntil);

/** May this person be rung automatically at this instant? Hours, pause and "Not today" together. */
export const canRingAt = (
  u: Pick<UserDoc, 'availability' | 'timeZone' | 'ringsPaused' | 'pausedUntil' | 'skipDate' | 'onboardingComplete'>,
  at: Millis,
): boolean =>
  u.onboardingComplete &&
  !isPaused(u, at) &&
  u.skipDate !== localDate(at, u.timeZone) &&
  isWithinHours(u.availability, u.timeZone, at);

export const everyDay = (start: string, end: string): Availability =>
  Object.fromEntries(WEEKDAYS.map((d) => [d, [{ start, end }]])) as unknown as Availability;

export const AVAILABILITY_PRESETS = {
  evenings: everyDay('18:00', '21:00'),
  lunch: everyDay('12:00', '14:00'),
  allDay: everyDay('09:00', '22:00'),
  offWork: {
    ...everyDay('18:00', '22:00'),
    sat: [{ start: '10:00', end: '22:00' }],
    sun: [{ start: '10:00', end: '22:00' }],
  } as Availability,
  weekends: {
    mon: [], tue: [], wed: [], thu: [], fri: [],
    sat: [{ start: '10:00', end: '21:00' }],
    sun: [{ start: '10:00', end: '21:00' }],
  } as Availability,
} as const;

/** Weekly minutes that two people share, ignoring one-off things like pauses. For "no shared hours". */
export const sharedMinutesNextWeek = (
  a: Pick<UserDoc, 'availability' | 'timeZone'>,
  b: Pick<UserDoc, 'availability' | 'timeZone'>,
  now: Millis,
): number => {
  const to = now + 7 * 24 * 3_600_000;
  return (
    intersect(
      availabilityIntervals(a.availability, a.timeZone, now, to),
      availabilityIntervals(b.availability, b.timeZone, now, to),
    ).reduce((sum, i) => sum + (i.end - i.start), 0) / 60_000
  );
};
