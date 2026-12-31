import { DateTime } from 'luxon';
import {
  advanceStreak,
  localDate,
  sortPair,
  type CallDoc,
  type FriendshipDoc,
  type Millis,
  type Rng,
} from '@app/shared';

export interface HistoryPerson {
  uid: string;
  timeZone: string;
}
export interface PairHistory {
  calls: { id: string; doc: CallDoc }[];
  friendship: Pick<
    FriendshipDoc,
    'createdAt' | 'lastTalkedAt' | 'totalCalls' | 'totalSeconds' | 'weekStreak' | 'lastStreakWeek'
  >;
}

/** Repeatable "random" numbers, so filling in history twice gives the same calls. */
export const seededRng = (seed: string): Rng => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5;
    const t = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
};

/**
 * Believable past calls for one pair, oldest first, with totals and a streak that match them.
 * `everyDays` is how often they tend to talk, and `quietDays` how long ago the last one was.
 */
export const pastCalls = (
  a: HistoryPerson,
  b: HistoryPerson,
  o: { days: number; everyDays: number; quietDays: number },
  now: Millis,
): PairHistory => {
  const members = sortPair(a.uid, b.uid);
  const zones: [string, string] = [a.timeZone, b.timeZone];
  const rng = seededRng(members.join('+'));
  const starts: Millis[] = [];
  for (
    let back = o.quietDays;
    back <= o.days;
    back += Math.max(1, Math.round(o.everyDays * (0.6 + rng() * 0.8)))
  ) {
    const day = DateTime.fromMillis(now, { zone: a.timeZone }).minus({ days: back });
    starts.unshift(
      day
        .set({ hour: 12 + Math.floor(rng() * 8), minute: Math.floor(rng() * 60), second: 5, millisecond: 0 })
        .toMillis(),
    );
  }
  const calls: PairHistory['calls'] = [];
  const f: PairHistory['friendship'] = {
    createdAt: DateTime.fromMillis(now)
      .minus({ days: o.days + 5 })
      .toMillis(),
    lastTalkedAt: null,
    totalCalls: 0,
    totalSeconds: 0,
    weekStreak: 0,
    lastStreakWeek: null,
  };
  for (const connectedAt of starts) {
    const extended = rng() < 0.25;
    const durationSeconds = extended
      ? 420 + Math.floor(rng() * 1500)
      : rng() < 0.7
        ? 300
        : 90 + Math.floor(rng() * 200);
    const endedAt = connectedAt + durationSeconds * 1000;
    if (endedAt >= now) continue;
    Object.assign(f, advanceStreak(f, connectedAt, zones));
    const id = `past-${localDate(connectedAt, 'utc')}-${Math.floor(rng() * 1e9).toString(36)}`;
    calls.push({
      id,
      doc: {
        members,
        kind: 'daily',
        status: 'ended',
        startedBy: null,
        ringingAt: connectedAt - 9000,
        ringExpiresAt: connectedAt + 21_000,
        connectDeadline: null,
        connectedAt,
        promptAt: extended ? null : connectedAt + 270_000,
        endsAt: connectedAt + (extended ? 3_600_000 : 300_000),
        warnAt: extended ? connectedAt + 3_540_000 : null,
        endedAt,
        extended,
        roomName: id,
        durationSeconds,
        counted: true,
        outcome: 'talked',
        gapDays: f.lastTalkedAt === null ? null : Math.floor((endedAt - f.lastTalkedAt) / 86_400_000),
        streakAfter: f.weekStreak,
      },
    });
    f.lastTalkedAt = endedAt;
    f.totalCalls++;
    f.totalSeconds += durationSeconds;
  }
  return { calls, friendship: f };
};
