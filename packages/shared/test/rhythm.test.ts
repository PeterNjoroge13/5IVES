import { describe, expect, it } from 'vitest';
import { addDays, everyDay, isOlder, planRings, rhythmAllows, type Rhythm } from '../src';
import { DAY, friends, input, mulberry32, person, utc } from './helpers';

const anytime = everyDay('00:00', '24:00');

/** Runs the planner once a day for `days` days, the way the server would, and returns ann's dates. */
const live = (rhythm: Rhythm, days: number, hours = anytime) => {
  const rng = mulberry32(7);
  const slots: { uid: string; localDate: string; scheduledFor: number }[] = [];
  for (let d = 0; d < days; d++)
    for (const r of planRings(input({
      users: [person('ann', 'UTC', hours, { rhythm }), person('bob', 'UTC', anytime), person('cat', 'UTC', anytime)],
      friendships: [friends('ann', 'bob'), friends('ann', 'cat'), friends('bob', 'cat')],
      existingSlots: [...slots], now: utc('2026-06-01T00:00') + d * DAY, rng,
    })))
      r.members.forEach((uid, i) => slots.push({ uid, localDate: r.localDates[i] as string, scheduledFor: r.scheduledFor }));
  return slots.filter((s) => s.uid === 'ann').map((s) => s.localDate).sort();
};
const gaps = (dates: string[]) => dates.slice(1).map((d, i) => (utc(d) - utc(dates[i] as string)) / DAY);

describe('how often someone wants a five', () => {
  it('every day is the default, and never stands in the way', () => {
    expect(rhythmAllows(undefined, 'ann', '2026-06-02', ['2026-06-01'])).toBe(true);
    expect(rhythmAllows('daily', 'ann', '2026-06-02', ['2026-06-01', '2026-06-03'])).toBe(true);
  });
  it('every few days leaves at least two quiet days, before and after', () => {
    for (const [date, ok] of [['2026-06-08', false], ['2026-06-09', false], ['2026-06-12', false], ['2026-06-13', true], ['2026-06-07', true]] as const)
      expect(rhythmAllows('some', 'ann', date, ['2026-06-10']), date).toBe(ok);
    const g = gaps(live('some', 60));
    expect(Math.min(...g)).toBeGreaterThanOrEqual(3);
    expect(g.length).toBeGreaterThan(12);
  });
  it('about once a week averages about a week, and does not settle on one weekday', () => {
    const dates = live('weekly', 200);
    const g = gaps(dates);
    expect(Math.min(...g)).toBeGreaterThanOrEqual(5);
    expect(g.reduce((a, b) => a + b, 0) / g.length).toBeGreaterThan(5.2);
    expect(g.reduce((a, b) => a + b, 0) / g.length).toBeLessThan(8);
    expect(new Set(dates.map((d) => new Date(utc(d)).getUTCDay())).size).toBeGreaterThan(4);
  });
  it('still reaches someone who is only free on weekends', () => {
    const weekend = { ...everyDay('10:00', '21:00'), mon: [], tue: [], wed: [], thu: [], fri: [] };
    expect(live('weekly', 100, weekend).length).toBeGreaterThan(8);
  });
  it('gives the same answer each time it is asked', () => {
    for (let i = 0; i < 30; i++) {
      const date = addDays('2026-06-01', i);
      expect(rhythmAllows('weekly', 'ann', date, ['2026-05-26'])).toBe(rhythmAllows('weekly', 'ann', date, ['2026-05-26']));
    }
  });
});

describe('is this app too old', () => {
  it('compares number by number', () => {
    for (const [mine, needed, old] of [
      ['1.2.0', '1.10.0', true], ['1.10.0', '1.2.0', false], ['1.2.0', '1.2.0', false], ['0.9.9', '1', true],
      ['1.0.0', '1', false], ['1.0.0-beta', '1.0.0', false], [null, '9.0.0', false], ['1.0.0', undefined, false], ['?', '2.0.0', false], ['1.0.0', 'junk', false],
    ] as const)
      expect(isOlder(mine, needed), `${mine} against ${needed}`).toBe(old);
  });
});
