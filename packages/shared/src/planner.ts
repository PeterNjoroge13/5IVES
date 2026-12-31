import { rhythmAllows } from './rhythm';
import { LIMITS } from './timing';
import { addDays, availabilityIntervals, canRingAt, firstInstantOf, intersect, localDate, type Interval } from './time';
import { pairId, type Availability, type Frequency, type Millis, type Rhythm } from './types';

export type Rng = () => number;

export interface PlannerUser {
  uid: string;
  timeZone: string;
  availability: Availability;
  ringsPaused: boolean;
  pausedUntil: Millis | null;
  skipDate: string | null;
  onboardingComplete: boolean;
  /** Has at least one device, or is a demo person. */
  reachable: boolean;
  rhythm?: Rhythm;
}
export interface PlannerFriendship {
  members: [string, string];
  accepted: boolean;
  blocked: boolean;
}
export interface PlannerInput {
  users: PlannerUser[];
  friendships: PlannerFriendship[];
  /** prefs[uid][friendUid]. Missing means "normal". */
  prefs: Record<string, Record<string, Frequency>>;
  /** Keyed by pairId. */
  history: Record<string, { lastTalkedAt: Millis | null; missStreak: number }>;
  existingSlots: { uid: string; localDate: string; scheduledFor: Millis }[];
  now: Millis;
  rng: Rng;
}
export interface PlannedRing {
  members: [string, string];
  localDates: [string, string];
  scheduledFor: Millis;
}

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;
const WEIGHT: Record<Frequency, number> = { more: 1.5, normal: 1, less: 0.5, never: 0 };

/** Also used to pick who "Try someone else" rings. */
export const scorePair = (
  p: { lastTalkedAt: Millis | null; missStreak: number; prefA: Frequency; prefB: Frequency },
  now: Millis,
  rng: Rng,
): number => {
  const days = p.lastTalkedAt === null ? 30 : Math.min(30, Math.max(0, (now - p.lastTalkedAt) / DAY));
  const weight = Math.min(WEIGHT[p.prefA], WEIGHT[p.prefB]);
  const misses = p.missStreak >= 2 ? 0.5 : 1;
  // +1 so people who talked today still have an order; up to 3 points of noise.
  return (days + 1) * weight * misses + rng() * 3 * weight;
};

interface Edge {
  a: PlannerUser;
  b: PlannerUser;
  dateA: string;
  dateB: string;
  segments: Interval[];
  score: number;
}

interface Person {
  user: PlannerUser;
  hours: Interval[];
  /** Each local date, as real instants. */
  days: (Interval & { date: string })[];
}

const localDays = (from: Millis, to: Millis, zone: string): Person['days'] => {
  const days: Person['days'] = [];
  const startOf = (date: string) => {
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    return firstInstantOf({ year, month, day }, zone).toMillis();
  };
  for (let date = localDate(from, zone), start = startOf(date); start < to; ) {
    const next = addDays(date, 1);
    const end = startOf(next);
    days.push({ date, start, end });
    date = next;
    start = end;
  }
  return days;
};

/** Splits shared time wherever either person's date changes, so each piece belongs to one date each. */
const splitByDates = (overlap: Interval[], a: Person, b: Person) =>
  a.days.flatMap((x) =>
    b.days.flatMap((y) => {
      const segments = intersect(overlap, intersect([x], [y]));
      return segments.length ? [{ dateA: x.date, dateB: y.date, segments }] : [];
    }),
  );

export const planRings = (input: PlannerInput): PlannedRing[] => {
  const { now, rng } = input;
  const to = now + LIMITS.planHorizonMs;
  // Look further than we plan, to see which days are only partly in view.
  const lookTo = to + DAY;

  const people = new Map<string, Person>();
  const daysIn = new Map<string, Person['days']>();
  for (const user of input.users) {
    if (!user.onboardingComplete || !user.reachable) continue;
    if (user.ringsPaused && (user.pausedUntil === null || user.pausedUntil >= to)) continue;
    const hours = availabilityIntervals(user.availability, user.timeZone, now, lookTo);
    if (!hours.length) continue;
    const days = daysIn.get(user.timeZone) ?? localDays(now, lookTo, user.timeZone);
    daysIn.set(user.timeZone, days);
    people.set(user.uid, { user, hours, days });
  }

  const taken = new Set(input.existingSlots.map((s) => `${s.uid}|${s.localDate}`));
  const datesOf = new Map<string, string[]>();
  const addDate = (uid: string, date: string) => datesOf.set(uid, [...(datesOf.get(uid) ?? []), date]);
  for (const s of input.existingSlots) addDate(s.uid, s.localDate);
  const inRhythm = (u: PlannerUser, date: string) => rhythmAllows(u.rhythm, u.uid, date, datesOf.get(u.uid) ?? []);
  const ringTimes = new Map<string, Millis[]>();
  for (const s of input.existingSlots) ringTimes.set(s.uid, [...(ringTimes.get(s.uid) ?? []), s.scheduledFor]);

  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const f of input.friendships) {
    const key = pairId(...f.members);
    if (!f.accepted || f.blocked || seen.has(key) || f.members[0] === f.members[1]) continue;
    seen.add(key);
    const a = people.get(f.members[0]);
    const b = people.get(f.members[1]);
    if (!a || !b) continue;
    const prefA = input.prefs[a.user.uid]?.[b.user.uid] ?? 'normal';
    const prefB = input.prefs[b.user.uid]?.[a.user.uid] ?? 'normal';
    if (prefA === 'never' || prefB === 'never') continue;
    const overlap = intersect(a.hours, b.hours).filter((o) => o.end - o.start >= LIMITS.minOverlapMs);
    const h = input.history[key] ?? { lastTalkedAt: null, missStreak: 0 };
    for (const g of splitByDates(overlap, a, b)) {
      if (taken.has(`${a.user.uid}|${g.dateA}`) || taken.has(`${b.user.uid}|${g.dateB}`)) continue;
      if (!inRhythm(a.user, g.dateA) || !inRhythm(b.user, g.dateB)) continue;
      edges.push({ a: a.user, b: b.user, ...g, score: scorePair({ ...h, prefA, prefB }, now, rng) });
    }
  }

  const farFromOthers = (uid: string, t: Millis) =>
    (ringTimes.get(uid) ?? []).every((o) => Math.abs(o - t) >= LIMITS.minGapBetweenRingsMs);
  // Every minute of the call, because a clock change can put a short hole in the middle of it.
  const callMinutes = Array.from({ length: LIMITS.tailMs / MINUTE }, (_, i) => i * MINUTE);
  const allowed = (e: Edge, t: Millis) =>
    callMinutes.every((m) => canRingAt(e.a, t + m) && canRingAt(e.b, t + m)) &&
    localDate(t, e.a.timeZone) === e.dateA &&
    localDate(t, e.b.timeZone) === e.dateB &&
    farFromOthers(e.a.uid, t) &&
    farFromOthers(e.b.uid, t);

  const pickMinute = (e: Edge): Millis | null => {
    const minutes: Millis[] = [];
    for (const s of e.segments) {
      const first = Math.ceil(Math.max(s.start, now + LIMITS.minLeadMs) / MINUTE) * MINUTE;
      for (let t = first; t <= Math.min(s.end, to) - LIMITS.tailMs; t += MINUTE) minutes.push(t);
    }
    // Usually the first draw is fine, so the date checks run once or twice, not once per minute.
    while (minutes.length) {
      const i = Math.min(minutes.length - 1, Math.floor(rng() * minutes.length));
      const t = minutes[i] as Millis;
      if (allowed(e, t)) return t;
      minutes[i] = minutes[minutes.length - 1] as Millis;
      minutes.pop();
    }
    return null;
  };

  const nodeA = (e: Edge) => `${e.a.uid}|${e.dateA}`;
  const nodeB = (e: Edge) => `${e.b.uid}|${e.dateB}`;
  const byNode = new Map<string, Set<Edge>>();
  for (const e of edges)
    for (const n of [nodeA(e), nodeB(e)]) byNode.set(n, (byNode.get(n) ?? new Set()).add(e));

  // Wait until all of a person's shared time on a date is in view. Otherwise, with a run every 15
  // minutes, each ring would be planned the moment its first minutes came into range: always at the
  // start of the hours, and always with whichever friend starts earliest. A day that is about to
  // begin never waits.
  const ready = (node: string, user: PlannerUser, date: string) =>
    date <= localDate(now + HOUR, user.timeZone) ||
    [...(byNode.get(node) ?? [])].every((e) => (e.segments[e.segments.length - 1] as Interval).end <= to);
  const waiting = edges.filter((e) => !ready(nodeA(e), e.a, e.dateA) || !ready(nodeB(e), e.b, e.dateB));
  const drop = (e: Edge) => {
    byNode.get(nodeA(e))?.delete(e);
    byNode.get(nodeB(e))?.delete(e);
  };

  waiting.forEach(drop);

  const plan: PlannedRing[] = [];
  const pairsPlanned = new Set<string>();
  const rank = (e: Edge) => (pairsPlanned.has(pairId(e.a.uid, e.b.uid)) ? e.score / 10 : e.score);
  for (;;) {
    // Whoever has the fewest options goes first, so nobody is left out needlessly. Ties are common
    // (two friends who each know only me), and there the better pair wins, not the order of the list.
    let best: Edge | null = null;
    let fewest = Infinity;
    for (const set of byNode.values()) {
      if (set.size === 0 || set.size > fewest) continue;
      const top = [...set].reduce((x, y) => (rank(y) > rank(x) ? y : x));
      if (best === null || set.size < fewest || rank(top) > rank(best)) best = top;
      fewest = set.size;
    }
    if (best === null) break;
    // An earlier pick in this same run may have used up someone's few days.
    const at = inRhythm(best.a, best.dateA) && inRhythm(best.b, best.dateB) ? pickMinute(best) : null;
    if (at === null) {
      drop(best);
      continue;
    }
    plan.push({ members: [best.a.uid, best.b.uid], localDates: [best.dateA, best.dateB], scheduledFor: at });
    addDate(best.a.uid, best.dateA);
    addDate(best.b.uid, best.dateB);
    pairsPlanned.add(pairId(best.a.uid, best.b.uid));
    for (const uid of [best.a.uid, best.b.uid]) ringTimes.set(uid, [...(ringTimes.get(uid) ?? []), at]);
    for (const n of [nodeA(best), nodeB(best)]) {
      for (const e of [...(byNode.get(n) ?? [])]) drop(e);
      byNode.delete(n);
    }
  }
  return plan;
};
