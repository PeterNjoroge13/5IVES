import { describe, expect, it } from 'vitest';
import { callMoment, weeksFilled } from '../src';

describe('callMoment', () => {
  const call = { counted: true, gapDays: 3, durationSeconds: 300 };
  const say = (c: { counted?: boolean; gapDays?: number | null }, calls = 7, seconds = 2000) => callMoment({ ...call, ...c }, { totalCalls: calls, totalSeconds: seconds });
  it('says nothing about an ordinary call, or one too short to count', () => {
    expect(say({})).toBeNull();
    expect(say({ counted: false, gapDays: null })).toBeNull();
  });
  it('notices a first call, and a long gap without making it sad', () => {
    expect(say({ gapDays: null }, 1)).toBe('Your first call together.');
    expect(say({ gapDays: 13 })).toBeNull();
    expect(say({ gapDays: 14 }, 10)).toBe('Your first call in 14 days.');
  });
  it.each([5, 10, 25, 50, 75, 100, 200])('notices call %i', (n) => expect(say({}, n)).toBe(`That was your ${n}th call together.`));
  it.each([4, 6, 11, 101])('leaves call %i alone', (n) => expect(say({}, n)).toBeNull());
  it('notices the call that reached another hour, once', () => {
    expect(say({}, 12, 3600)).toBe("You've talked for an hour in total now.");
    expect(say({}, 13, 3900)).toBeNull();
    expect(say({}, 26, 7250)).toBe("You've talked for 2 hours in total now.");
  });
  it('waits for the totals when they are not here yet', () => expect(callMoment(call, null)).toBeNull());
});

it('draws weeks five at a time', () => expect([0, 1, 4, 5, 6, 10, 11].map(weeksFilled)).toEqual([0, 1, 4, 5, 1, 5, 1]));
