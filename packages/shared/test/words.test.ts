import { describe, expect, it } from 'vitest';
import { otherMember, pairId, recapId, sinceTalked, slotId, sortPair, talkedFor } from '../src';
import { DAY, utc } from './helpers';

describe('sinceTalked', () => {
  const now = utc('2026-06-10T12:00');
  it.each([
    [0, 'You talked today'], [1, 'You talked yesterday'], [2, '2 days since you talked'], [13, '13 days since you talked'],
    [14, '2 weeks since you talked'], [59, '8 weeks since you talked'], [60, '2 months since you talked'],
    [364, '12 months since you talked'], [365, 'Over a year since you talked'],
  ])('%i days ago', (days, text) => expect(sinceTalked(now - days * DAY, now, 'UTC')).toBe(text));
  it('has words for a first call, and copes with a clock that is slightly off', () => {
    expect(sinceTalked(null, now, 'UTC')).toBe("You haven't talked yet");
    expect(sinceTalked(now + 5000, now, 'UTC')).toBe('You talked today');
  });
  it('counts local days, not 24-hour blocks, through clock changes', () => {
    const NY = 'America/New_York';
    expect(sinceTalked(utc('2026-06-10T03:50'), utc('2026-06-10T04:10'), NY)).toBe('You talked yesterday');
    expect(sinceTalked(utc('2026-06-10T03:50'), utc('2026-06-10T04:10'), 'UTC')).toBe('You talked today');
    expect(sinceTalked(utc('2026-03-08T05:00'), utc('2026-03-09T04:00'), NY)).toBe('You talked yesterday');
    expect(sinceTalked(utc('2026-11-01T04:00'), utc('2026-11-02T04:30'), NY)).toBe('You talked today');
  });
});

describe('talkedFor', () => {
  it.each([
    [0, 'less than a minute'], [59, 'less than a minute'], [60, '1 minute'], [300, '5 minutes'], [3569, '59 minutes'],
    [3599, '1 hour'], [3660, '1 hour 1 minute'], [7200, '2 hours'], [9000, '2 hours 30 minutes'],
  ])('%i seconds', (s, text) => expect(talkedFor(s)).toBe(text));
});

it('IDs do not depend on who comes first', () => {
  expect(pairId('b', 'a')).toBe(pairId('a', 'b'));
  expect(sortPair('b', 'a')).toEqual(['a', 'b']);
  expect([otherMember(['a', 'b'], 'a'), otherMember(['a', 'b'], 'b')]).toEqual(['b', 'a']);
  expect([slotId('a', '2026-12-31'), recapId('a', '2026-12')]).toEqual(['a_2026-12-31', 'a_202612']);
});
