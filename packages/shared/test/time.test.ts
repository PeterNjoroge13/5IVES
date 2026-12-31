import { Settings } from 'luxon';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AVAILABILITY_PRESETS, addDays, availabilityIntervals, canRingAt, everyDay, intersect, isPaused, isValidTimeZone,
  isWithinHours, localDate, minutesOf, sharedMinutesNextWeek, type Availability, type TimeWindow,
} from '../src';
import { DAY, HOUR, MIN, insideHours, mulberry32, person, pick, utc, wall } from './helpers';

const NY = 'America/New_York';
const none: Availability = { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] };
const spans = (a: Availability, zone: string, from: string, to: string) =>
  availabilityIntervals(a, zone, utc(from), utc(to)).map((i) => [
    new Date(i.start).toISOString().slice(0, 16), new Date(i.end).toISOString().slice(0, 16),
  ]);
const realNow = Settings.now;
afterEach(() => { Settings.now = realNow; });

describe('dates and small helpers', () => {
  it('uses the local date of the person', () => {
    expect(localDate(utc('2027-01-01T03:00'), NY)).toBe('2026-12-31');
    expect(localDate(utc('2027-01-01T03:00'), 'Africa/Nairobi')).toBe('2027-01-01');
  });
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('reads clock times and zones', () => {
    expect([minutesOf('00:00'), minutesOf('09:05'), minutesOf('24:00')]).toEqual([0, 545, 1440]);
    expect(isValidTimeZone(NY)).toBe(true);
    expect(isValidTimeZone('Mars/Base')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
  });
});

describe('availabilityIntervals', () => {
  it('converts, clips and handles a window that crosses midnight', () => {
    expect(spans(everyDay('18:00', '21:00'), NY, '2026-06-01T00:00', '2026-06-02T00:00')).toEqual([
      ['2026-06-01T00:00', '2026-06-01T01:00'], ['2026-06-01T22:00', '2026-06-02T00:00'],
    ]);
    // 2026-06-05 is a Friday.
    const friday = { ...none, fri: [{ start: '22:00', end: '02:00' }] };
    expect(spans(friday, 'UTC', '2026-06-05T00:00', '2026-06-07T00:00')).toEqual([['2026-06-05T22:00', '2026-06-06T02:00']]);
    expect(spans(friday, 'UTC', '2026-06-06T01:00', '2026-06-06T12:00')).toEqual([['2026-06-06T01:00', '2026-06-06T02:00']]);
  });
  it('merges touching and overlapping windows, across midnight too', () => {
    const a = { ...none, mon: [{ start: '20:00', end: '24:00' }, { start: '19:00', end: '21:00' }], tue: [{ start: '00:00', end: '01:00' }] };
    expect(spans(a, 'UTC', '2026-06-01T00:00', '2026-06-03T00:00')).toEqual([['2026-06-01T19:00', '2026-06-02T01:00']]);
    expect(spans(none, 'UTC', '2026-06-01', '2026-06-08')).toEqual([]);
  });

  it.each([
    // Clocks forward: 02:00 to 03:00 does not exist, so this window is an hour shorter.
    [NY, '01:00', '04:00', '2026-03-08', '2026-03-08T06:00', '2026-03-08T08:00'],
    ['Europe/London', '00:30', '03:00', '2026-03-29', '2026-03-29T00:30', '2026-03-29T02:00'],
    ['Australia/Sydney', '01:00', '04:00', '2026-10-04', '2026-10-03T15:00', '2026-10-03T17:00'],
    ['Australia/Lord_Howe', '01:00', '04:00', '2026-10-04', '2026-10-03T14:30', '2026-10-03T17:00'],
    // Clocks back: an hour longer.
    [NY, '00:30', '03:00', '2026-11-01', '2026-11-01T04:30', '2026-11-01T08:00'],
    ['Europe/London', '00:30', '03:00', '2026-10-25', '2026-10-24T23:30', '2026-10-25T03:00'],
    ['Australia/Sydney', '01:00', '04:00', '2026-04-05', '2026-04-04T14:00', '2026-04-04T18:00'],
    ['Australia/Lord_Howe', '01:00', '04:00', '2026-04-05', '2026-04-04T14:00', '2026-04-04T17:30'],
    // Edges inside the missing hour move to the moment of the change.
    [NY, '02:30', '05:00', '2026-03-08', '2026-03-08T07:00', '2026-03-08T09:00'],
    [NY, '00:30', '02:30', '2026-03-08', '2026-03-08T05:30', '2026-03-08T07:00'],
  ])('%s %s to %s on %s', (zone, start, end, date, from, to) => {
    const got = spans(everyDay(start, end), zone, `${addDays(date, -1)}T00:00`, `${addDays(date, 2)}T00:00`);
    expect(got).toContainEqual([from, to]);
  });
  it('gives nothing for hours that lie wholly in the missing hour', () => {
    expect(spans(everyDay('02:15', '02:45'), NY, '2026-03-08T00:00', '2026-03-09T00:00')).toEqual([]);
  });
  it('does not depend on the real date when a clock time happens twice', () => {
    for (const today of ['2026-01-10', '2026-07-10']) {
      Settings.now = () => utc(today);
      expect(spans(everyDay('01:10', '01:40'), NY, '2026-11-01T04:00', '2026-11-01T12:00')).toEqual([['2026-11-01T05:10', '2026-11-01T05:40']]);
    }
  });

  it('agrees with the wall clock, minute by minute, for random hours in many zones', () => {
    const rng = mulberry32(77);
    const hhmm = () => `${String(Math.floor(rng() * 24)).padStart(2, '0')}:${pick(rng, ['00', '15', '30', '45'])}`;
    // No zone here changes its clocks in this week. Clock changes are covered above.
    const zones = [NY, 'Africa/Nairobi', 'Asia/Kathmandu', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Australia/Lord_Howe'];
    const from = utc('2026-06-10T07:00');
    for (let n = 0; n < 60; n++) {
      const zone = pick(rng, zones);
      const a = Object.fromEntries(Object.keys(none).map((d) => {
        const list: TimeWindow[] = [];
        for (let k = Math.floor(rng() * 3); k > 0; k--) {
          const w = { start: hhmm(), end: rng() < 0.1 ? '24:00' : hhmm() };
          if (w.start !== w.end) list.push(w);
        }
        return [d, list];
      })) as unknown as Availability;
      const got = availabilityIntervals(a, zone, from, from + 2 * DAY);
      for (let t = from; t < from + 2 * DAY; t += 15 * MIN) {
        const want = insideHours(a, zone, t);
        expect(got.some((i) => i.start <= t && t < i.end)).toBe(want);
        expect(isWithinHours(a, zone, t)).toBe(want);
      }
    }
  });
});

describe('isWithinHours', () => {
  it('includes the start and excludes the end', () => {
    const a = everyDay('18:00', '21:00');
    expect([utc('2026-06-01T17:59'), utc('2026-06-01T18:00'), utc('2026-06-01T20:59'), utc('2026-06-01T21:00')]
      .map((t) => isWithinHours(a, 'UTC', t))).toEqual([false, true, true, false]);
  });
  it('gives the hours after midnight to the day the window started', () => {
    const a = { ...none, fri: [{ start: '22:00', end: '02:00' }] };
    expect(isWithinHours(a, 'UTC', utc('2026-06-06T01:59'))).toBe(true);
    expect(isWithinHours(a, 'UTC', utc('2026-06-06T02:00'))).toBe(false);
    expect(isWithinHours(a, 'UTC', utc('2026-06-05T01:00'))).toBe(false);
    expect(isWithinHours(a, 'UTC', utc('2026-06-06T23:00'))).toBe(false);
  });
  it('matches the wall clock through every clock change', () => {
    const cases: [string, string][] = [
      [NY, '2026-03-08'], [NY, '2026-11-01'], ['Europe/London', '2026-03-29'], ['Europe/London', '2026-10-25'],
      ['Australia/Sydney', '2026-10-04'], ['Australia/Sydney', '2026-04-05'],
      ['Australia/Lord_Howe', '2026-10-04'], ['Australia/Lord_Howe', '2026-04-05'], ['America/Havana', '2026-11-01'],
    ];
    const a = { ...everyDay('01:10', '02:40'), sat: [{ start: '23:00', end: '01:20' }] };
    for (const [zone, date] of cases)
      for (let t = utc(date) - 14 * HOUR; t < utc(date) + 14 * HOUR; t += 5 * MIN)
        expect(isWithinHours(a, zone, t), `${zone} ${wall(t, zone).time}`).toBe(insideHours(a, zone, t));
  });
});

describe('intersect, pauses and shared time', () => {
  it('intersects lists and ignores touching edges', () => {
    expect(intersect([{ start: 0, end: 10 }, { start: 20, end: 30 }], [{ start: 5, end: 25 }])).toEqual([{ start: 5, end: 10 }, { start: 20, end: 25 }]);
    expect(intersect([{ start: 0, end: 10 }], [{ start: 10, end: 20 }])).toEqual([]);
    expect(intersect([], [{ start: 0, end: 1 }])).toEqual([]);
  });
  it('knows when a pause is over', () => {
    expect(isPaused({ ringsPaused: true, pausedUntil: null }, 5)).toBe(true);
    expect(isPaused({ ringsPaused: true, pausedUntil: 10 }, 9)).toBe(true);
    expect(isPaused({ ringsPaused: true, pausedUntil: 10 }, 10)).toBe(false);
    expect(isPaused({ ringsPaused: false, pausedUntil: 10 }, 5)).toBe(false);
  });
  it('checks hours, pause, skip and onboarding together, so late changes are caught', () => {
    const t = utc('2026-06-02T01:00'); // 21:00 on June 1 in New York
    const u = person('a', NY, everyDay('20:00', '22:00'));
    expect(canRingAt(u, t)).toBe(true);
    expect(canRingAt({ ...u, skipDate: '2026-06-01' }, t)).toBe(false);
    expect(canRingAt({ ...u, skipDate: '2026-06-02' }, t)).toBe(true);
    expect(canRingAt({ ...u, ringsPaused: true }, t)).toBe(false);
    expect(canRingAt({ ...u, onboardingComplete: false }, t)).toBe(false);
    expect(canRingAt({ ...u, availability: everyDay('08:00', '09:00') }, t)).toBe(false);
    expect(canRingAt({ ...u, timeZone: 'Africa/Nairobi' }, t)).toBe(false);
  });
  it('counts the minutes two people share in a week', () => {
    const a = { availability: AVAILABILITY_PRESETS.evenings, timeZone: NY };
    const b = { availability: AVAILABILITY_PRESETS.evenings, timeZone: 'Africa/Nairobi' };
    expect(sharedMinutesNextWeek(a, a, utc('2026-06-01'))).toBe(7 * 180);
    expect(sharedMinutesNextWeek(a, b, utc('2026-06-01'))).toBe(0);
    expect(sharedMinutesNextWeek({ ...a, availability: AVAILABILITY_PRESETS.lunch }, b, utc('2026-06-01'))).toBe(7 * 120);
  });
});
