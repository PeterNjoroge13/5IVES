import { describe, expect, it } from 'vitest';
import {
  LIMITS, WEEKDAYS, everyDay, pairId, planRings, scorePair,
  type Availability, type Frequency, type PlannedRing, type PlannerInput, type PlannerUser, type TimeWindow,
} from '../src';
import { DAY, HOUR, MIN, deepFreeze, friends, input, insideHours, mulberry32, person, pick, utc, wall } from './helpers';

const NY = 'America/New_York';
const NBO = 'Africa/Nairobi';
const anytime = everyDay('00:00', '24:00');
const NOON = utc('2026-06-10T12:00');
const slotsOf = (plan: PlannedRing[]) =>
  plan.flatMap((r) => r.members.map((uid, i) => ({ uid, localDate: r.localDates[i] as string, scheduledFor: r.scheduledFor })));

/** Every promise the planner makes, checked with Intl clocks instead of the planner's own helpers. */
const checkPlan = (plan: PlannedRing[], q: PlannerInput) => {
  const byUid = new Map(q.users.map((u) => [u.uid, u]));
  const taken = new Set(q.existingSlots.map((s) => `${s.uid} ${s.localDate}`));
  const times = q.existingSlots.map((s) => [s.uid, s.scheduledFor] as const);
  for (const r of plan) {
    const [a, b] = r.members;
    expect(a).not.toBe(b);
    const links = q.friendships.filter((f) => pairId(...f.members) === pairId(a, b));
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((f) => f.accepted && !f.blocked)).toBe(true);
    expect(q.prefs[a]?.[b]).not.toBe('never');
    expect(q.prefs[b]?.[a]).not.toBe('never');
    expect(r.scheduledFor % MIN).toBe(0);
    expect(r.scheduledFor).toBeGreaterThanOrEqual(q.now + 10 * MIN);
    expect(r.scheduledFor).toBeLessThanOrEqual(q.now + DAY - 6 * MIN);
    r.members.forEach((uid, i) => {
      const u = byUid.get(uid) as PlannerUser;
      const date = wall(r.scheduledFor, u.timeZone).date;
      expect(r.localDates[i]).toBe(date);
      const slot = `${uid} ${date}`;
      expect(taken.has(slot), `second ring for ${slot}`).toBe(false);
      taken.add(slot);
      expect(u.onboardingComplete && u.reachable).toBe(true);
      expect(date).not.toBe(u.skipDate);
      if (u.ringsPaused) expect(u.pausedUntil !== null && u.pausedUntil <= r.scheduledFor).toBe(true);
      for (let m = 0; m <= 5; m++)
        expect(insideHours(u.availability, u.timeZone, r.scheduledFor + m * MIN), `${uid} at +${m}`).toBe(true);
      for (const [who, t] of times) if (who === uid) expect(Math.abs(t - r.scheduledFor)).toBeGreaterThanOrEqual(6 * HOUR);
      times.push([uid, r.scheduledFor]);
    });
  }
};
const run = (q: PlannerInput) => {
  const plan = planRings(deepFreeze(q));
  checkPlan(plan, q);
  return plan;
};

const ZONES = [
  NY, NBO, 'Europe/London', 'Australia/Sydney', 'Australia/Lord_Howe', 'Asia/Kolkata', 'Asia/Kathmandu', 'America/Los_Angeles',
  'America/St_Johns', 'America/Havana', 'America/Santiago', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Pacific/Chatham', 'UTC',
];
const randomHours = (rng: () => number): Availability => {
  const hhmm = () => `${String(Math.floor(rng() * 24)).padStart(2, '0')}:${String(Math.floor(rng() * 12) * 5).padStart(2, '0')}`;
  return Object.fromEntries(WEEKDAYS.map((d) => {
    const list: TimeWindow[] = [];
    for (let k = Math.floor(rng() * 4); k > 0; k--) {
      const w = { start: hhmm(), end: rng() < 0.1 ? '24:00' : hhmm() };
      if (w.start !== w.end) list.push(w);
    }
    return [d, list];
  })) as unknown as Availability;
};
const randomWorld = (rng: () => number, now: number) => {
  const users = Array.from({ length: Math.floor(rng() * 9) }, (_, i) => {
    const timeZone = pick(rng, ZONES);
    const r = rng();
    return person(`u${i}`, timeZone, randomHours(rng), {
      ringsPaused: r < 0.2,
      pausedUntil: r < 0.1 ? null : r < 0.3 ? now + Math.floor(rng() * 72) * HOUR : null,
      skipDate: rng() < 0.2 ? wall(now + Math.floor(rng() * 3) * DAY, timeZone).date : null,
      onboardingComplete: rng() > 0.05,
      reachable: rng() > 0.05,
    });
  });
  const friendships: PlannerInput['friendships'] = [];
  const prefs: Record<string, Record<string, Frequency>> = {};
  const history: PlannerInput['history'] = {};
  for (const a of users) for (const b of users) {
    if (a.uid >= b.uid || rng() > 0.6) continue;
    friendships.push({ members: rng() < 0.5 ? [a.uid, b.uid] : [b.uid, a.uid], accepted: rng() > 0.1, blocked: rng() < 0.1 });
    if (rng() < 0.4) (prefs[a.uid] ??= {})[b.uid] = pick(rng, ['more', 'less', 'never', 'normal'] as const);
    if (rng() < 0.4) (prefs[b.uid] ??= {})[a.uid] = pick(rng, ['more', 'less', 'never', 'normal'] as const);
    if (rng() < 0.5) history[pairId(a.uid, b.uid)] = { lastTalkedAt: now - Math.floor(rng() * 40 * DAY), missStreak: Math.floor(rng() * 4) };
  }
  return { users, friendships, prefs, history };
};

describe('random schedules', () => {
  it('keeps every promise for hundreds of groups over several days', () => {
    const rng = mulberry32(2026);
    const starts = ['2026-06-10', '2026-12-30', '2026-03-07', '2026-03-28', '2026-04-04', '2026-10-03', '2026-10-24', '2026-10-31', '2026-09-05'];
    let rings = 0;
    for (let n = 0; n < 270; n++) {
      const start = utc(starts[n % starts.length] as string) + Math.floor(rng() * DAY);
      const world = randomWorld(rng, start);
      let slots: PlannerInput['existingSlots'] = [];
      for (let now = start; now < start + 3 * DAY; now += 7 * HOUR + 15 * MIN) {
        const plan = run({ ...world, existingSlots: slots, now, rng });
        slots = [...slots, ...slotsOf(plan)];
        rings += plan.length;
      }
      expect(new Set(slots.map((s) => `${s.uid} ${s.localDate}`)).size).toBe(slots.length);
    }
    expect(rings).toBeGreaterThan(500);
  }, 30_000);

  it('finds a ring for two friends exactly when a brute-force search does', () => {
    const rng = mulberry32(5);
    const zones = ZONES.filter((z) => z !== 'America/Santiago');
    let yes = 0;
    let no = 0;
    for (let n = 0; n < 200; n++) {
      const narrow = () => {
        const h = Math.floor(rng() * 24);
        const m = Math.floor(rng() * 60);
        const end = (h * 60 + m + 5 + Math.floor(rng() * 400)) % 1440;
        const s = (x: number) => String(x).padStart(2, '0');
        return everyDay(`${s(h)}:${s(m)}`, `${s(Math.floor(end / 60))}:${s(end % 60)}`);
      };
      const [a, b] = [person('a', pick(rng, zones), narrow()), person('b', pick(rng, zones), narrow())];
      const now = utc('2026-06-10') + Math.floor(rng() * 1440) * MIN;
      const both = Array.from({ length: 2881 }, (_, i) =>
        i < 2880 && [a, b].every((u) => insideHours(u.availability, u.timeZone, now + i * MIN)));
      const datesAt = (i: number) => [a, b].map((u) => wall(now + i * MIN, u.timeZone).date);
      const dates = (i: number) => datesAt(i).join();
      // A date is planned once all of its shared time is within a day, or once it is about to begin.
      const inView = (t: number) => [0, 1].every((who) => {
        const date = datesAt(t)[who] as string;
        if (date <= (datesAt(60)[who] as string)) return true;
        for (let i = 1440; i < 2880; i++) if (both[i] && datesAt(i)[who] === date) return false;
        return true;
      });
      let possible = false;
      for (let i = 0; i < 1440; i++) {
        if (!both[i]) continue;
        let end = i;
        while (both[end]) end++;
        if (end - i >= 10)
          for (let t = Math.max(i, 10); t + 6 <= Math.min(end, 1440) && !possible; t++) possible = dates(t) === dates(t + 5) && inView(t);
        i = end;
      }
      expect(run(input({ users: [a, b], friendships: [friends('a', 'b')], now, rng })).length > 0).toBe(possible);
      if (possible) yes++; else no++;
    }
    expect(Math.min(yes, no)).toBeGreaterThan(20);
  });
});

describe('time zones and midnight', () => {
  it('matches New York and Nairobi only where their hours really overlap', () => {
    // 12:00 to 14:00 in New York is 19:00 to 21:00 in Nairobi in summer.
    const seen: number[] = [];
    for (let seed = 0; seed < 150; seed++) {
      const plan = run(input({
        users: [person('ny', NY, everyDay('12:00', '14:00')), person('ke', NBO, everyDay('20:00', '22:00'))],
        friendships: [friends('ny', 'ke')], now: utc('2026-06-10T04:00'), rng: mulberry32(seed),
      }));
      expect(plan).toHaveLength(1);
      seen.push((plan[0] as PlannedRing).scheduledFor);
    }
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(utc('2026-06-10T17:00'));
    expect(Math.max(...seen)).toBeLessThanOrEqual(utc('2026-06-10T17:54'));
    expect(new Set(seen).size).toBeGreaterThan(30);
  });
  it('loses that overlap in winter, when New York moves and Nairobi does not', () => {
    const q = (now: string) => input({
      users: [person('ny', NY, everyDay('12:00', '13:00')), person('ke', NBO, everyDay('19:00', '20:00'))],
      friendships: [friends('ny', 'ke')], now: utc(now),
    });
    expect(run(q('2026-10-31T04:00'))).toHaveLength(1);
    expect(run(q('2026-11-01T05:00'))).toHaveLength(0);
    expect(run(q('2027-03-13T06:00'))).toHaveLength(0);
    expect(run(q('2027-03-14T05:00'))).toHaveLength(1);
  });
  it('gives each person their own date', () => {
    const [ring] = run(input({
      users: [person('ny', NY, everyDay('20:00', '21:00')), person('ke', NBO, everyDay('03:00', '04:00'))],
      friendships: [friends('ny', 'ke')], now: utc('2026-06-10T12:00'),
    }));
    expect(ring?.localDates).toEqual(['2026-06-10', '2026-06-11']);
  });

  it('uses both sides of a window that crosses midnight, once per date and never too close together', () => {
    for (let seed = 0; seed < 40; seed++) {
      const q = input({
        users: [person('a', 'UTC', everyDay('23:00', '01:00')), person('b', 'UTC', everyDay('22:30', '00:45'))],
        friendships: [friends('a', 'b')], now: NOON, rng: mulberry32(seed),
      });
      const plan = run(q);
      expect(plan.map((r) => r.localDates)).toEqual([['2026-06-10', '2026-06-10']]);
      // After midnight is a new date, but it is too soon after this ring.
      expect(run({ ...q, now: utc('2026-06-10T23:05'), existingSlots: slotsOf(plan) }).filter((r) => r.scheduledFor < NOON + DAY)).toEqual([]);
      // If the last ring was long ago, the part after midnight is used.
      const morning = ['a', 'b'].map((uid) => ({ uid, localDate: '2026-06-10', scheduledFor: utc('2026-06-10T08:00') }));
      const night = run({ ...q, now: utc('2026-06-10T23:50'), existingSlots: morning });
      expect(night.map((r) => r.localDates[0])).toEqual(['2026-06-11']);
    }
  });

  it.each([
    [NY, '2026-03-08'], [NY, '2026-11-01'], ['Europe/London', '2026-03-29'], ['Europe/London', '2026-10-25'],
    ['Australia/Sydney', '2026-10-04'], ['Australia/Sydney', '2026-04-05'],
    ['Australia/Lord_Howe', '2026-10-04'], ['Australia/Lord_Howe', '2026-04-05'],
  ])('stays inside the hours when the clocks change: %s %s', (zone, date) => {
    const windows = [['00:30', '03:30'], ['01:15', '01:58'], ['23:00', '01:58'], ['01:30', '02:40'], ['02:10', '02:50'], ['02:30', '04:00']];
    for (const [start, end] of windows as [string, string][])
      for (let seed = 0; seed < 25; seed++) {
        const plan = run(input({
          users: [person('a', zone, everyDay(start, end)), person('b', NBO, anytime)],
          friendships: [friends('a', 'b')], now: utc(date) - 14 * HOUR + seed * 20 * MIN, rng: mulberry32(seed),
        }));
        if (start === '00:30' && seed === 0) expect(plan).toHaveLength(1);
      }
  });
});

describe('who may be rung', () => {
  const pair = (more: Partial<PlannerUser> = {}, o: Partial<PlannerInput> = {}) =>
    run(input({ users: [person('a', 'UTC', anytime), person('b', 'UTC', anytime, more)], friendships: [friends('a', 'b')], now: NOON, ...o }));

  it('matches two ordinary friends', () => expect(pair().length).toBeGreaterThan(0));
  it('leaves out anyone paused, unreachable or not set up', () => {
    expect(pair({ ringsPaused: true })).toEqual([]);
    expect(pair({ ringsPaused: true, pausedUntil: NOON + 2 * DAY })).toEqual([]);
    expect(pair({ reachable: false })).toEqual([]);
    expect(pair({ onboardingComplete: false })).toEqual([]);
  });
  it('waits for a pause to end', () => {
    const until = NOON + 20 * HOUR;
    const mornings = everyDay('06:00', '10:00');
    for (let seed = 0; seed < 20; seed++) {
      const plan = pair({ ringsPaused: true, pausedUntil: until, availability: mornings }, { rng: mulberry32(seed) });
      expect(plan).toHaveLength(1);
      expect(plan[0]?.scheduledFor).toBeGreaterThanOrEqual(until);
    }
  });
  it('skips only the day that was skipped', () => {
    expect(pair({ skipDate: '2026-06-10' })).toEqual([]);
    const tomorrow = pair({ skipDate: '2026-06-10' }, { now: utc('2026-06-11') });
    expect(tomorrow.map((r) => r.localDates[1])).toEqual(['2026-06-11']);
  });
  it('leaves out blocked, pending, removed and "never" pairs, whoever chose it', () => {
    expect(pair({}, { friendships: [{ ...friends('a', 'b'), blocked: true }] })).toEqual([]);
    expect(pair({}, { friendships: [{ ...friends('a', 'b'), accepted: false }] })).toEqual([]);
    expect(pair({}, { friendships: [] })).toEqual([]);
    expect(pair({}, { prefs: { a: { b: 'never' } } })).toEqual([]);
    expect(pair({}, { prefs: { b: { a: 'never' }, a: { b: 'more' } } })).toEqual([]);
  });
  it('ignores friends who no longer exist, and a friendship with oneself', () => {
    expect(pair({}, { friendships: [friends('a', 'gone'), friends('a', 'a')] })).toEqual([]);
  });
});

describe('group sizes', () => {
  const group = (n: number) => Array.from({ length: n }, (_, i) => person(`p${i}`, 'UTC', everyDay('18:00', '21:00')));
  const all = (n: number) => group(n).flatMap((a, i) => group(n).slice(i + 1).map((b) => friends(a.uid, b.uid)));

  it.each([[2, 1], [3, 1], [5, 2], [6, 3], [9, 4]])('%i friends who all know each other get %i rings', (n, rings) => {
    expect(run(input({ users: group(n), friendships: all(n), now: NOON }))).toHaveLength(rings);
  });
  it('copes with nobody, one person, no friends and no overlap', () => {
    expect(run(input({ users: [], now: NOON }))).toEqual([]);
    expect(run(input({ users: group(1), now: NOON }))).toEqual([]);
    expect(run(input({ users: group(4), now: NOON }))).toEqual([]);
    const users = [person('a', 'UTC', everyDay('08:00', '10:00')), person('b', 'UTC', everyDay('10:00', '12:00'))];
    expect(run(input({ users, friendships: [friends('a', 'b')], now: NOON }))).toEqual([]);
  });
  it('needs ten shared minutes', () => {
    const q = (end: string) => input({
      users: [person('a', 'UTC', everyDay('18:00', end)), person('b', 'UTC', everyDay('18:00', '20:00'))],
      friendships: [friends('a', 'b')], now: NOON,
    });
    expect(run(q('18:09'))).toEqual([]);
    expect(run(q('18:10'))).toHaveLength(1);
  });
  it('matches people with one option first, so nobody is left out needlessly', () => {
    // "hub" likes "b" most, but "a" knows only "hub", and "b" can also talk to "c".
    for (let seed = 0; seed < 20; seed++) {
      const users = ['a', 'b', 'c', 'hub'].map((u) => person(u, 'UTC', everyDay('18:00', '21:00')));
      const plan = run(input({
        users, now: NOON, rng: mulberry32(seed), prefs: { hub: { b: 'more' }, b: { hub: 'more' } },
        friendships: [friends('hub', 'b'), friends('hub', 'a'), friends('b', 'c')],
      }));
      expect(plan.map((r) => pairId(...r.members)).sort()).toEqual(['a_hub', 'b_c']);
    }
  });
});

describe('running again', () => {
  it('adds nothing for the same moment, and nothing extra 15 minutes later', () => {
    const rng = mulberry32(9);
    for (let n = 0; n < 60; n++) {
      const users = Array.from({ length: 6 }, (_, i) => person(`p${i}`, pick(rng, ZONES), everyDay('09:00', '21:00')));
      const q = input({ users, friendships: users.flatMap((a, i) => users.slice(i + 1).map((b) => friends(a.uid, b.uid))), now: NOON, rng });
      const existingSlots = slotsOf(run(q));
      expect(run({ ...q, existingSlots })).toEqual([]);
      run({ ...q, existingSlots, now: NOON + 15 * MIN });
    }
  });
  it('gives the same plan for the same seed, and one ring for a friendship listed twice', () => {
    const q = () => input({
      users: [person('a', NY, everyDay('10:00', '12:00')), person('b', NY, everyDay('10:00', '12:00'))],
      friendships: [friends('a', 'b'), friends('b', 'a')], now: NOON, rng: mulberry32(4),
    });
    expect(run(q())).toHaveLength(1);
    expect(run(q())).toEqual(run(q()));
  });
  it('leaves a person with a slot today alone today', () => {
    const plan = run(input({
      users: [person('a', 'UTC', everyDay('18:00', '21:00')), person('b', 'UTC', everyDay('18:00', '21:00'))],
      friendships: [friends('a', 'b')], now: NOON, existingSlots: [{ uid: 'a', localDate: '2026-06-10', scheduledFor: NOON - 8 * HOUR }],
    }));
    expect(plan).toEqual([]);
  });
});

describe('running every 15 minutes for three weeks', () => {
  /** Rings per pair and minutes after 18:00, feeding results back and remembering who talked. */
  const live = (prefs: PlannerInput['prefs'], hours: Record<string, Availability>, links: [string, string][]) => {
    const rng = mulberry32(12);
    const start = utc('2026-06-01');
    const users = Object.entries(hours).map(([uid, h]) => person(uid, 'UTC', h));
    let existingSlots: PlannerInput['existingSlots'] = [];
    const history: PlannerInput['history'] = {};
    const counts: Record<string, number> = {};
    const minutes: number[] = [];
    let waiting: PlannedRing[] = [];
    for (let now = start; now < start + 21 * DAY; now += 15 * MIN) {
      for (const r of waiting.filter((x) => x.scheduledFor <= now)) history[pairId(...r.members)] = { lastTalkedAt: r.scheduledFor, missStreak: 0 };
      waiting = waiting.filter((x) => x.scheduledFor > now);
      const plan = run({ ...input({ users, now, rng }), friendships: links.map((l) => friends(...l)), prefs, history: { ...history }, existingSlots });
      existingSlots = [...existingSlots, ...slotsOf(plan)];
      waiting.push(...plan);
      for (const r of plan) {
        const id = pairId(...r.members);
        counts[id] = (counts[id] ?? 0) + 1;
        minutes.push((r.scheduledFor % DAY) / MIN - 18 * 60);
      }
    }
    return { counts, minutes };
  };
  const evening = everyDay('18:00', '21:00');

  it('stays a surprise: rings land all over the shared time', () => {
    const { minutes } = live({}, { me: evening, x: evening }, [['me', 'x']]);
    expect(minutes.length).toBeGreaterThanOrEqual(21);
    for (const third of [0, 1, 2]) expect(minutes.filter((m) => Math.floor(m / 60) === third).length).toBeGreaterThan(2);
  });
  it('shares the days between friends, even if one of them is free earlier', () => {
    const { counts } = live({}, { me: evening, x: evening, y: everyDay('19:30', '22:00') }, [['me', 'x'], ['me', 'y']]);
    expect(counts.me_x).toBeGreaterThan(6);
    expect(counts.me_y).toBeGreaterThan(6);
  });
  it('rings someone set to "more" more often than someone set to "less"', () => {
    const { counts } = live({ me: { x: 'less', y: 'more' }, y: { me: 'more' } }, { me: evening, x: evening, y: evening }, [['me', 'x'], ['me', 'y']]);
    expect(counts.me_y).toBeGreaterThan((counts.me_x ?? 0) * 1.5);
    expect(counts.me_x).toBeGreaterThan(0);
  });
  it('gives people who are always free one ring every day', () => {
    const { minutes } = live({}, { me: anytime, x: anytime }, [['me', 'x']]);
    expect(minutes.length).toBeGreaterThanOrEqual(21);
    expect(new Set(minutes.map((m) => Math.floor((m + 18 * 60) / 360))).size).toBe(4);
  });
});

describe('choosing between friends', () => {
  /** How often "me" is matched with x instead of y. */
  const share = (o: Partial<PlannerInput>) => {
    let x = 0;
    for (let seed = 0; seed < 300; seed++) {
      const plan = run(input({
        users: ['me', 'x', 'y'].map((u) => person(u, 'UTC', everyDay('18:00', '21:00'))),
        friendships: seed % 2 ? [friends('me', 'x'), friends('me', 'y')] : [friends('me', 'y'), friends('me', 'x')],
        now: NOON, rng: mulberry32(seed), ...o,
      }));
      expect(plan).toHaveLength(1);
      if (plan[0]?.members.includes('x')) x++;
    }
    return x / 300;
  };
  const ago = (days: number, missStreak = 0) => ({ lastTalkedAt: NOON - days * DAY, missStreak });

  it('is about even when nothing sets them apart', () => {
    expect(share({})).toBeGreaterThan(0.2);
    expect(share({})).toBeLessThan(0.8);
  });
  it('follows preference, recency and missed attempts', () => {
    expect(share({ prefs: { me: { x: 'more' }, x: { me: 'more' } } })).toBeGreaterThan(0.9);
    expect(share({ prefs: { x: { me: 'less' } } })).toBeLessThan(0.1);
    expect(share({ history: { me_x: ago(20), me_y: ago(2) } })).toBeGreaterThan(0.9);
    expect(share({ history: { me_x: ago(20, 2), me_y: ago(20) } })).toBeLessThan(0.1);
  });
  it('still varies when friends are close', () => {
    const s = share({ history: { me_x: ago(11), me_y: ago(10) } });
    expect(s).toBeGreaterThan(0.6);
    expect(s).toBeLessThan(0.98);
  });
  it('scores by the lower preference, up to 30 days, halved after two misses', () => {
    const score = (o: Partial<Parameters<typeof scorePair>[0]>) =>
      scorePair({ lastTalkedAt: null, missStreak: 0, prefA: 'normal', prefB: 'normal', ...o }, NOON, () => 0);
    expect(score({ lastTalkedAt: NOON - 90 * DAY })).toBe(score({}));
    expect(score({ prefA: 'more' })).toBe(score({}));
    expect(score({ prefA: 'more', prefB: 'more' })).toBeCloseTo(score({}) * 1.5);
    expect(score({ prefA: 'more', prefB: 'less' })).toBeCloseTo(score({}) / 2);
    expect(score({ prefB: 'never' })).toBe(0);
    expect(score({ missStreak: 1 })).toBe(score({}));
    expect(score({ missStreak: 2 })).toBeLessThan(score({}));
    expect(score({ lastTalkedAt: NOON + DAY })).toBe(score({ lastTalkedAt: NOON }));
  });
  it('keeps the limits the brief asks for', () => {
    expect([LIMITS.minLeadMs, LIMITS.tailMs, LIMITS.minOverlapMs, LIMITS.maxLateMs]).toEqual([10 * MIN, 6 * MIN, 10 * MIN, 5 * MIN]);
  });
});
