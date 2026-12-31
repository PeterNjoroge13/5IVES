import { WEEKDAYS, type Availability, type PlannerInput, type PlannerUser, type TimeWindow } from '../src';

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const utc = (iso: string): number => {
  const t = Date.parse(iso.length === 10 ? `${iso}T00:00:00Z` : iso.endsWith('Z') ? iso : `${iso}Z`);
  if (Number.isNaN(t)) throw new Error(`bad test date ${iso}`);
  return t;
};

/** Small seeded generator, so every "random" test is the same each run. */
export const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const pick = <T>(rng: () => number, list: readonly T[]): T => list[Math.floor(rng() * list.length)] as T;

/** Freezes everything, so a function that changes its input throws. */
export const deepFreeze = <T>(x: T): T => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x);
    Object.values(x).forEach(deepFreeze);
  }
  return x;
};

// The wall clock below uses Intl, not Luxon or the code under test, so it can catch mistakes in both.
const formats = new Map<string, Intl.DateTimeFormat>();
export const wall = (at: number, zone: string) => {
  let f = formats.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', weekday: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    formats.set(zone, f);
  }
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, x.value])) as Record<string, string>;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    weekday: WEEKDAYS.findIndex((d) => d === p.weekday?.toLowerCase()),
    time: `${p.hour}:${p.minute}`,
  };
};

/** "HH:mm" strings sort like times, so no arithmetic is shared with the source. */
export const insideHours = (availability: Availability, zone: string, at: number): boolean => {
  const w = wall(at, zone);
  const on = (i: number): TimeWindow[] => availability[WEEKDAYS[(i + 7) % 7]!];
  return (
    on(w.weekday).some((x) => x.start <= w.time && (x.end <= x.start || w.time < x.end)) ||
    on(w.weekday - 1).some((x) => x.end <= x.start && w.time < x.end)
  );
};

export const person = (uid: string, timeZone: string, availability: Availability, more: Partial<PlannerUser> = {}): PlannerUser => ({
  uid, timeZone, availability,
  ringsPaused: false, pausedUntil: null, skipDate: null, onboardingComplete: true, reachable: true,
  ...more,
});
export const friends = (a: string, b: string) => ({ members: [a, b] as [string, string], accepted: true, blocked: false });
export const input = (o: Partial<PlannerInput> & Pick<PlannerInput, 'users' | 'now'>): PlannerInput => ({
  friendships: [], prefs: {}, history: {}, existingSlots: [], rng: mulberry32(1), ...o,
});
