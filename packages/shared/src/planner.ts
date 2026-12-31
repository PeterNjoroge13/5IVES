import { LIMITS } from './timing';
import { availabilityIntervals, canRingAt, intersect, localDate, type Interval } from './time';
import { pairId, type Availability, type Frequency, type Millis } from './types';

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

/** Splits shared time wherever either person's date changes, so each piece belongs to one date each. */
const splitByDates = (overlap: Interval[], a: PlannerUser, b: PlannerUser) => {
  const groups = new Map<string, { dateA: string; dateB: string; segments: Interval[] }>();
  for (const o of overlap) {
    let start = o.start;
    while (start < o.end) {
      const dateA = localDate(start, a.timeZone);
      const dateB = localDate(start, b.timeZone);
      const same = (t: Millis) => localDate(t, a.timeZone) === dateA && localDate(t, b.timeZone) === dateB;
      let end = o.end;
      if (!same(end - 1)) {
        // Binary search for the first instant that belongs to another date.
        let lo = start;
        let hi = end - 1;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (same(mid)) lo = mid;
          else hi = mid;
        }
        end = hi;
      }
      const key = `${dateA}|${dateB}`;
      const g = groups.get(key) ?? { dateA, dateB, segments: [] };
      g.segments.push({ start, end });
      groups.set(key, g);
      start = end;
    }
  }
  return [...groups.values()];
};

export const planRings = (input: PlannerInput): PlannedRing[] => {
  const { now, rng } = input;
  const to = now + LIMITS.planHorizonMs;

  const people = new Map<string, { user: PlannerUser; hours: Interval[] }>();
  for (const user of input.users) {
    if (!user.onboardingComplete || !user.reachable) continue;
    if (user.ringsPaused && (user.pausedUntil === null || user.pausedUntil >= to)) continue;
    const hours = availabilityIntervals(user.availability, user.timeZone, now, to);
    if (hours.length) people.set(user.uid, { user, hours });
  }

  const taken = new Set(input.existingSlots.map((s) => `${s.uid}|${s.localDate}`));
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
    for (const g of splitByDates(overlap, a.user, b.user)) {
      if (taken.has(`${a.user.uid}|${g.dateA}`) || taken.has(`${b.user.uid}|${g.dateB}`)) continue;
      edges.push({ a: a.user, b: b.user, ...g, score: scorePair({ ...h, prefA, prefB }, now, rng) });
    }
  }

  const farFromOthers = (uid: string, t: Millis) =>
    (ringTimes.get(uid) ?? []).every((o) => Math.abs(o - t) >= LIMITS.minGapBetweenRingsMs);
  const allowed = (e: Edge, t: Millis) =>
    [t, t + LIMITS.tailMs - MINUTE].every((x) => canRingAt(e.a, x) && canRingAt(e.b, x)) &&
    localDate(t, e.a.timeZone) === e.dateA &&
    localDate(t, e.b.timeZone) === e.dateB &&
    farFromOthers(e.a.uid, t) &&
    farFromOthers(e.b.uid, t);

  const pickMinute = (e: Edge): Millis | null => {
    const minutes: Millis[] = [];
    for (const s of e.segments) {
      const first = Math.ceil(Math.max(s.start, now + LIMITS.minLeadMs) / MINUTE) * MINUTE;
      for (let t = first; t <= s.end - LIMITS.tailMs; t += MINUTE) minutes.push(t);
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
  const drop = (e: Edge) => {
    byNode.get(nodeA(e))?.delete(e);
    byNode.get(nodeB(e))?.delete(e);
  };

  const plan: PlannedRing[] = [];
  const pairsPlanned = new Set<string>();
  for (;;) {
    // Whoever has the fewest options goes first, so nobody is left out needlessly.
    let node: string | null = null;
    let fewest = Infinity;
    for (const [n, set] of byNode) {
      if (set.size > 0 && set.size < fewest) {
        fewest = set.size;
        node = n;
      }
    }
    if (node === null) break;
    const options = [...(byNode.get(node) as Set<Edge>)];
    const rank = (e: Edge) => (pairsPlanned.has(pairId(e.a.uid, e.b.uid)) ? e.score / 10 : e.score);
    const best = options.reduce((x, y) => (rank(y) > rank(x) ? y : x));
    const at = pickMinute(best);
    if (at === null) {
      drop(best);
      continue;
    }
    plan.push({ members: [best.a.uid, best.b.uid], localDates: [best.dateA, best.dateB], scheduledFor: at });
    pairsPlanned.add(pairId(best.a.uid, best.b.uid));
    for (const uid of [best.a.uid, best.b.uid]) ringTimes.set(uid, [...(ringTimes.get(uid) ?? []), at]);
    for (const n of [nodeA(best), nodeB(best)]) {
      for (const e of [...(byNode.get(n) ?? [])]) drop(e);
      byNode.delete(n);
    }
  }
  return plan;
};
