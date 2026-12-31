import { describe, expect, it } from 'vitest';
import { advanceStreak, isoWeek, nextWeek, visibleStreak } from '../src';
import { DAY, mulberry32, utc } from './helpers';

const NY = 'America/New_York';
const NBO = 'Africa/Nairobi';
const none = { weekStreak: 0, lastStreakWeek: null };
const at = (weekStreak: number, lastStreakWeek: string) => ({ weekStreak, lastStreakWeek });
const talk = (dates: string[], zones: [string, string] = ['UTC', 'UTC']) =>
  dates.reduce<{ weekStreak: number; lastStreakWeek: string | null }>((s, d) => advanceStreak(s, utc(d), zones), none);

describe('weeks', () => {
  it('run Monday to Sunday in local time', () => {
    expect(isoWeek(utc('2026-06-14T23:59'), 'UTC')).toBe('2026-W24');
    expect(isoWeek(utc('2026-06-15T00:00'), 'UTC')).toBe('2026-W25');
    expect(isoWeek(utc('2026-06-15T03:00'), NY)).toBe('2026-W24');
  });
  it('handle new year and week 53', () => {
    expect(isoWeek(utc('2026-12-31'), 'UTC')).toBe('2026-W53');
    expect(isoWeek(utc('2027-01-03'), 'UTC')).toBe('2026-W53');
    expect(isoWeek(utc('2027-01-04'), 'UTC')).toBe('2027-W01');
    expect(isoWeek(utc('2024-12-30'), 'UTC')).toBe('2025-W01');
    expect([nextWeek('2026-W09'), nextWeek('2026-W52'), nextWeek('2026-W53'), nextWeek('2025-W52')])
      .toEqual(['2026-W10', '2026-W53', '2027-W01', '2026-W01']);
  });
  it('nextWeek is always seven days on', () => {
    for (let t = utc('2024-01-03'); t < utc('2033-01-01'); t += 7 * DAY) expect(nextWeek(isoWeek(t, 'UTC'))).toBe(isoWeek(t + 7 * DAY, 'UTC'));
  });
});

describe('advanceStreak', () => {
  it('starts at one and counts each week once', () => {
    expect(talk(['2026-06-08'])).toEqual(at(1, '2026-W24'));
    expect(talk(['2026-06-08', '2026-06-09', '2026-06-14'])).toEqual(at(1, '2026-W24'));
    expect(talk(['2026-06-08', '2026-06-21', '2026-06-22'])).toEqual(at(3, '2026-W26'));
  });
  it('starts again after a missed week', () => expect(talk(['2026-06-08', '2026-06-15', '2026-06-29'])).toEqual(at(1, '2026-W27')));
  it('continues over the year, with and without week 53', () => {
    expect(talk(['2026-12-22', '2026-12-31', '2027-01-03', '2027-01-04'])).toEqual(at(3, '2027-W01'));
    expect(talk(['2025-12-28', '2025-12-29', '2026-01-05'])).toEqual(at(3, '2026-W02'));
    expect(talk(['2026-12-22', '2027-01-04'])).toEqual(at(1, '2027-W01'));
  });
  it('ignores a call that is recorded very late', () => {
    expect(advanceStreak(at(6, '2026-W24'), utc('2026-05-20'), ['UTC', 'UTC'])).toEqual(at(6, '2026-W24'));
    expect(advanceStreak(at(6, '2027-W01'), utc('2026-12-20'), ['UTC', 'UTC'])).toEqual(at(6, '2027-W01'));
  });

  // Sunday evening in New York is already Monday in Nairobi.
  const SUNDAY = '2026-06-15T01:00'; // week 24 in New York, week 25 in Nairobi
  it('a Sunday evening call helps, whichever week is missing', () => {
    expect(advanceStreak(at(4, '2026-W23'), utc(SUNDAY), [NY, NBO])).toEqual(at(5, '2026-W24'));
    expect(advanceStreak(at(4, '2026-W24'), utc(SUNDAY), [NY, NBO])).toEqual(at(5, '2026-W25'));
    expect(advanceStreak(at(4, '2026-W25'), utc(SUNDAY), [NBO, NY])).toEqual(at(4, '2026-W25'));
  });
  it('a Sunday evening call never leads to a break the following week', () => {
    // Nairobi talked in weeks 24, 25 and 26, so this must not start again.
    expect(talk(['2026-06-10T12:00', SUNDAY, '2026-06-24T12:00'], [NY, NBO]).weekStreak).toBe(3);
    expect(talk([SUNDAY, '2026-06-24T12:00'], [NY, NBO]).weekStreak).toBe(2);
  });
  it('is never broken for anyone who talked every week of their own calendar', () => {
    const rng = mulberry32(8);
    for (let n = 0; n < 200; n++) {
      const zone = n % 2 ? NY : NBO;
      let s: ReturnType<typeof advanceStreak> = none;
      // One random moment in each local week, over a year end.
      for (let w = 0; w < 10; w++) {
        const monday = utc('2026-11-16') + w * 7 * DAY + (zone === NY ? 5 : -3) * 3_600_000;
        const next = advanceStreak(s, monday + Math.floor(rng() * 7 * DAY), [NY, NBO]);
        expect(next.weekStreak).toBeGreaterThanOrEqual(Math.max(1, s.weekStreak));
        s = next;
      }
      expect(s.weekStreak).toBeGreaterThanOrEqual(9);
    }
  });
});

describe('visibleStreak', () => {
  it('stays through the week after the last call, then goes quietly', () => {
    const s = at(5, '2026-W53');
    expect(visibleStreak(s, utc('2027-01-01'), 'UTC')).toBe(5);
    expect(visibleStreak(s, utc('2027-01-10T23:59'), 'UTC')).toBe(5);
    expect(visibleStreak(s, utc('2027-01-11'), 'UTC')).toBe(0);
    expect(visibleStreak(s, utc('2027-01-11'), NY)).toBe(5);
    expect(visibleStreak(none, utc('2027-01-01'), 'UTC')).toBe(0);
  });
});
