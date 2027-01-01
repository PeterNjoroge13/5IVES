import { describe, expect, it } from 'vitest';
import { buildFeed, pairId, places, sortPair, type FeedCall } from '../src';
import { DAY, utc } from './helpers';

const NOW = utc('2027-01-13T18:00');
const call = (a: string, b: string, endedAt: number, o: Partial<FeedCall> = {}): FeedCall => ({
  members: sortPair(a, b), counted: true, connectedAt: endedAt - 300_000, endedAt, durationSeconds: 300, streakAfter: 1, ...o,
});
/** me knows ann and bob. cat is only ann's friend. */
const see = (calls: FeedCall[], o: { out?: string[]; apart?: string[]; zones?: Record<string, string>; now?: number } = {}) =>
  buildFeed({
    viewer: 'me', zone: o.zones?.me ?? 'UTC', friends: new Set(['ann', 'bob']), calls,
    inFeed: new Map(['me', 'ann', 'bob', 'cat', 'dan'].filter((u) => !o.out?.includes(u)).map((u) => [u, o.zones?.[u] ?? 'UTC'])),
    pairs: new Set(calls.map((c) => pairId(...c.members)).filter((p) => !o.apart?.includes(p))),
    now: o.now ?? NOW,
  });
const yesterday = NOW - DAY;

describe('who sees what', () => {
  it('shows friends by ID, me first, and never says who a stranger is', () => {
    const f = see([call('ann', 'bob', yesterday), call('me', 'bob', yesterday - 1000), call('ann', 'cat', yesterday - 2000), call('cat', 'dan', yesterday)]);
    expect(f.days).toEqual([{ date: '2027-01-12', items: [
      { a: 'ann', b: 'bob', minutes: 5, weeks: 0 }, { a: 'me', b: 'bob', minutes: 5, weeks: 0 }, { a: 'ann', b: null, minutes: 5, weeks: 0 },
    ] }]);
    expect(JSON.stringify(f)).not.toMatch(/cat|dan/);
  });
  it('holds today back, by everybody\'s clock', () => {
    expect(see([call('ann', 'bob', NOW - 60_000)]).days).toEqual([]);
    const late = call('ann', 'bob', utc('2027-01-12T23:00'));
    const justAfter = utc('2027-01-13T00:30');
    expect(see([late], { now: justAfter }).days).toHaveLength(1);
    // Still yesterday evening for Ann.
    expect(see([late], { now: justAfter, zones: { ann: 'America/New_York' } }).days).toEqual([]);
    expect(see([late], { now: justAfter, zones: { me: 'America/New_York' } }).days).toEqual([]);
  });
  it('gives no times away', () => expect(JSON.stringify(see([call('ann', 'bob', yesterday)]))).not.toContain(String(yesterday)));
  it('drops a call everywhere when either person left the feed or they parted ways', () => {
    const calls = [call('ann', 'bob', yesterday, { streakAfter: 4 })];
    for (const o of [{ out: ['ann'] }, { out: ['bob'] }, { apart: ['ann_bob'] }]) expect(see(calls, o)).toEqual({ on: true, days: [], time: [], streaks: [] });
  });
  it('leaves out calls that did not count', () => {
    expect(see([call('ann', 'bob', yesterday, { counted: false }), call('ann', 'bob', yesterday, { connectedAt: null })]).days).toEqual([]);
  });
});

describe('the boards', () => {
  it('adds up 30 days, and lists a week', () => {
    const f = see([call('ann', 'bob', NOW - 5 * DAY), call('ann', 'bob', NOW - 20 * DAY, { durationSeconds: 600 }), call('me', 'ann', NOW - 40 * DAY)]);
    expect(f.days).toHaveLength(1);
    expect(f.time).toEqual([{ uid: 'ann', minutes: 15 }, { uid: 'bob', minutes: 15 }]);
  });
  it('ranks streaks that are alive, between people I know', () => {
    const f = see([
      call('ann', 'bob', yesterday, { streakAfter: 5 }), call('ann', 'bob', NOW - 8 * DAY, { streakAfter: 4 }),
      call('me', 'bob', NOW - 21 * DAY, { streakAfter: 9 }), call('ann', 'cat', yesterday, { streakAfter: 30 }),
      call('me', 'ann', yesterday, { streakAfter: 1 }),
    ]);
    expect(f.streaks).toEqual([{ a: 'ann', b: 'bob', weeks: 5 }]);
  });
  it('joins several calls by the same two on one day', () => {
    expect(see([call('ann', 'bob', yesterday), call('ann', 'bob', yesterday - 3_600_000)]).days[0]?.items).toEqual([{ a: 'ann', b: 'bob', minutes: 10, weeks: 0 }]);
  });
  it('shares a place on a tie', () => expect(places([9, 7, 7, 4])).toEqual([1, 2, 2, 4]));
});
