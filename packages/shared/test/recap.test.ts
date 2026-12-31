import { Settings } from 'luxon';
import { afterEach, describe, expect, it } from 'vitest';
import { DELETED_NAME, DELETED_UID, buildRecap, isRecapDay, monthRange, previousMonth } from '../src';
import { HOUR, utc } from './helpers';

const NY = 'America/New_York';
const NOW = utc('2027-01-01T15:00');
const names = { bob: 'Bob', cat: 'Cat', dan: 'Dan' };
const call = (friend: string, connectedAt: string | null, o: { seconds?: number; counted?: boolean; gapDays?: number | null } = {}) => ({
  members: (friend < 'me' ? [friend, 'me'] : ['me', friend]) as [string, string],
  connectedAt: connectedAt === null ? null : utc(connectedAt),
  counted: o.counted ?? true, durationSeconds: o.seconds ?? 300, gapDays: o.gapDays ?? null,
});
const recap = (calls: ReturnType<typeof call>[], zone = 'UTC', month = '2026-12') => buildRecap('me', month, zone, calls, names, NOW);
const realNow = Settings.now;
afterEach(() => { Settings.now = realNow; });

describe('months', () => {
  it('are local', () => {
    expect(previousMonth(utc('2027-01-01T03:00'), NY)).toBe('2026-11');
    expect(previousMonth(utc('2027-01-01T03:00'), 'Africa/Nairobi')).toBe('2026-12');
    expect(isRecapDay(utc('2027-01-01T03:00'), NY)).toBe(false);
    expect(isRecapDay(utc('2027-01-01T05:00'), NY)).toBe(true);
    expect(isRecapDay(utc('2027-01-02T05:00'), NY)).toBe(false);
  });
  it('start and end at local midnight, over clock changes and the year end', () => {
    expect(monthRange('2026-03', NY)).toEqual({ start: utc('2026-03-01T05:00'), end: utc('2026-04-01T04:00') });
    expect(monthRange('2026-12', 'Africa/Nairobi')).toEqual({ start: utc('2026-11-30T21:00'), end: utc('2026-12-31T21:00') });
  });
  it('leave no hole between them, even when midnight happens twice', () => {
    for (const today of ['2026-01-10', '2026-07-10']) {
      Settings.now = () => utc(today);
      expect(monthRange('2026-10', 'America/Havana').end).toBe(utc('2026-11-01T04:00'));
      expect(monthRange('2026-11', 'America/Havana').start).toBe(utc('2026-11-01T04:00'));
    }
  });
});

describe('buildRecap', () => {
  it('is null when there is nothing nice to say', () => {
    expect(recap([])).toBeNull();
    expect(recap([call('bob', '2026-12-10', { counted: false }), call('bob', null)])).toBeNull();
    expect(recap([call('bob', '2026-11-30'), call('bob', '2027-01-01')])).toBeNull();
    expect(recap([{ ...call('bob', '2026-12-10'), members: ['bob', 'cat'] }])).toBeNull();
  });
  it('adds up calls and minutes per friend, most calls first', () => {
    expect(recap([
      call('bob', '2026-12-02', { seconds: 900 }), call('cat', '2026-12-03', { seconds: 100 }),
      call('cat', '2026-12-04', { seconds: 200, gapDays: 1 }), call('dan', '2026-12-05', { seconds: 950, gapDays: 41 }),
      call('bob', '2026-12-06', { counted: false, seconds: 30, gapDays: 90 }),
    ])).toEqual({
      uid: 'me', month: '2026-12', createdAt: NOW, totalCalls: 4, totalSeconds: 2150,
      people: [
        { uid: 'cat', displayName: 'Cat', calls: 2, seconds: 300 },
        { uid: 'dan', displayName: 'Dan', calls: 1, seconds: 950 },
        { uid: 'bob', displayName: 'Bob', calls: 1, seconds: 900 },
      ],
      peopleUids: ['cat', 'dan', 'bob'], mostCalled: 'cat', longestGap: { uid: 'dan', displayName: 'Dan', days: 41 },
    });
  });
  it('puts a call in the month where this person was', () => {
    const late = [call('bob', '2027-01-01T04:59')]; // 23:59 on December 31 in New York
    expect(recap(late, NY)?.totalCalls).toBe(1);
    expect(recap(late, 'Africa/Nairobi')).toBeNull();
    expect(recap(late, 'Africa/Nairobi', '2027-01')?.totalCalls).toBe(1);
    expect(recap([call('bob', '2026-12-01T05:00')], NY)?.totalCalls).toBe(1);
    expect(recap([{ ...call('bob', '2026-12-01T05:00'), connectedAt: utc('2026-12-01T05:00') - HOUR / 60 }], NY)).toBeNull();
  });
  it('has no longest gap when there were only first calls or same-day calls', () => {
    expect(recap([call('bob', '2026-12-10'), call('bob', '2026-12-10', { gapDays: 0 })])?.longestGap).toBeNull();
  });
  it('is kind about people who are gone', () => {
    expect(recap([call(DELETED_UID, '2026-12-10', { gapDays: 3 })])).toMatchObject({
      people: [{ displayName: DELETED_NAME }], longestGap: { displayName: DELETED_NAME },
    });
    expect(recap([call('zed', '2026-12-10')])?.people[0]?.displayName).toBe('A friend');
  });
});
