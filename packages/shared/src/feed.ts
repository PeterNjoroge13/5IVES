import { isoWeek, visibleStreak } from './streak';
import { addDays, localDate } from './time';
import { otherMember, pairId, type CallDoc, type Millis } from './types';

/** How far back the two halves of the feed look. */
export const FEED_DAYS = 7;
export const BOARD_DAYS = 30;
const BOARD_ROWS = 10;
/** A streak is two weeks or more. */
const MIN_STREAK = 2;

/** Two people who talked. `b` is null when it's somebody the viewer doesn't know. The names come from the app. */
export interface FeedPair {
  a: string;
  b: string | null;
}
export interface FeedItem extends FeedPair {
  minutes: number;
  /** Weeks in a row after this call, or 0 when that's not worth saying. */
  weeks: number;
}
export interface Feed {
  /** False when the viewer has left the feed. Then everything else is empty. */
  on: boolean;
  /** Newest day first. */
  days: { date: string; items: FeedItem[] }[];
  /** Most time talking, last 30 days. */
  time: { uid: string; minutes: number }[];
  /** Longest streaks between two people the viewer knows. */
  streaks: { a: string; b: string; weeks: number }[];
}
export const NO_FEED: Feed = { on: false, days: [], time: [], streaks: [] };

export type FeedCall = Pick<CallDoc, 'members' | 'counted' | 'connectedAt' | 'endedAt' | 'durationSeconds' | 'streakAfter'>;

/**
 * What one person sees. Every rule about who sees what is here:
 * - Only calls that counted, and only when both people are in the feed and still friends.
 * - Only from the day after, by everyone's clock. So it never shows who is around now, why a call today didn't
 *   happen, or who is already taken for today.
 * - The day, never the time.
 * - Somebody the viewer isn't friends with is never named.
 */
export const buildFeed = (i: {
  viewer: string;
  zone: string;
  friends: ReadonlySet<string>;
  calls: readonly FeedCall[];
  /** Time zones of the people who are in the feed. Anyone missing has left it, or is gone. */
  inFeed: ReadonlyMap<string, string>;
  /** Pairs who are friends now. */
  pairs: ReadonlySet<string>;
  now: Millis;
}): Feed => {
  const { viewer, zone, now } = i;
  const today = localDate(now, zone);
  const knows = (uid: string) => uid === viewer || i.friends.has(uid);
  const calls = i.calls
    .filter((c): c is FeedCall & { connectedAt: number; endedAt: number } => {
      if (!c.counted || c.connectedAt === null || c.endedAt === null) return false;
      const { endedAt } = c;
      return (
        c.members.some(knows) &&
        i.pairs.has(pairId(...c.members)) &&
        localDate(endedAt, zone) < today &&
        c.members.every((m) => {
          const theirs = i.inFeed.get(m);
          return theirs !== undefined && localDate(endedAt, theirs) < localDate(now, theirs);
        })
      );
    })
    .sort((x, y) => y.endedAt - x.endedAt);

  /** The viewer first, then whoever they know. */
  const order = ([x, y]: [string, string]): FeedPair => {
    const a = x === viewer || (y !== viewer && knows(x)) ? x : y;
    const b = otherMember([x, y], a);
    return { a, b: knows(b) ? b : null };
  };

  const since = addDays(today, -FEED_DAYS);
  const days = new Map<string, Map<string, { pair: FeedPair; seconds: number; weeks: number }>>();
  const seconds = new Map<string, number>();
  const streaks = new Map<string, { a: string; b: string; weeks: number }>();
  const boardSince = addDays(today, -BOARD_DAYS);
  for (const c of calls) {
    const date = localDate(c.endedAt, zone);
    const key = pairId(...c.members);
    const pair = order(c.members);
    const weeks = c.streakAfter ?? 0;
    if (date >= since) {
      const day = days.get(date) ?? new Map<string, { pair: FeedPair; seconds: number; weeks: number }>();
      days.set(date, day);
      const item = day.get(key) ?? { pair, seconds: 0, weeks: 0 };
      day.set(key, { pair, seconds: item.seconds + c.durationSeconds, weeks: Math.max(item.weeks, weeks) });
    }
    if (date < boardSince) continue;
    for (const m of c.members) if (knows(m)) seconds.set(m, (seconds.get(m) ?? 0) + c.durationSeconds);
    // Newest first, so the first one seen for a pair is where their streak stands.
    if (!streaks.has(key)) {
      const alive = visibleStreak({ weekStreak: weeks, lastStreakWeek: isoWeek(c.connectedAt, zone) }, now, zone);
      streaks.set(key, { a: pair.a, b: pair.b ?? '', weeks: pair.b === null ? 0 : alive });
    }
  }
  const minutes = (s: number) => Math.max(1, Math.round(s / 60));
  return {
    on: true,
    days: [...days].map(([date, items]) => ({
      date,
      items: [...items.values()].map((x) => ({ ...x.pair, minutes: minutes(x.seconds), weeks: x.weeks >= MIN_STREAK ? x.weeks : 0 })),
    })),
    time: [...seconds]
      .map(([uid, s]) => ({ uid, minutes: minutes(s) }))
      .sort((x, y) => y.minutes - x.minutes || (x.uid < y.uid ? -1 : 1))
      .slice(0, BOARD_ROWS),
    streaks: [...streaks.values()]
      .filter((s) => s.weeks >= MIN_STREAK)
      .sort((x, y) => y.weeks - x.weeks || (x.a + x.b < y.a + y.b ? -1 : 1))
      .slice(0, BOARD_ROWS),
  };
};

/** Places with ties: 1, 2, 2, 4. */
export const places = (values: readonly number[]): number[] => values.map((v) => values.indexOf(v) + 1);
