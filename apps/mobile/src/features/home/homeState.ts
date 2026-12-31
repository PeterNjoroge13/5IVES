import { availabilityIntervals, isOver, isPaused, localDate, otherMember, type CallDoc, type Millis, type UserDoc } from '@app/shared';
import { DateTime } from 'luxon';

/** The one thing Home says. Built only from what the person already knows, never from a planned ring. */
export type HomeState =
  | { kind: 'paused'; until: Millis | null }
  | { kind: 'skipping' }
  | { kind: 'noFriends'; waitingOn: number }
  | { kind: 'talked'; friendUid: string; seconds: number }
  | { kind: 'missed'; friendUid: string; canCallBack: boolean }
  | { kind: 'noHours' }
  | { kind: 'hoursOver' }
  /** `someDay` when they asked for less than one a day. It says nothing about today. */
  | { kind: 'waiting'; someDay?: boolean };

export const homeState = (i: {
  uid: string;
  me: UserDoc;
  friendUids: readonly string[];
  waitingOn: number;
  /** Newest first. */
  calls: readonly CallDoc[];
  /** Friends who share no hours with me, or null when that isn't known yet. */
  noOverlap: readonly string[] | null;
  now: Millis;
}): HomeState => {
  const { me, now, uid } = i;
  if (isPaused(me, now)) return { kind: 'paused', until: me.pausedUntil };
  const today = localDate(now, me.timeZone);
  if (me.skipDate === today) return { kind: 'skipping' };

  const mine = i.calls.filter((c) => isOver(c) && localDate(c.endedAt ?? c.ringingAt, me.timeZone) === today);
  const talked = mine.find((c) => c.outcome === 'talked');
  if (talked) return { kind: 'talked', friendUid: otherMember(talked.members, uid), seconds: talked.durationSeconds };

  if (i.friendUids.length === 0) return { kind: 'noFriends', waitingOn: i.waitingOn };
  const missed = mine[0];
  if (missed) {
    const friendUid = otherMember(missed.members, uid);
    return { kind: 'missed', friendUid, canCallBack: i.friendUids.includes(friendUid) };
  }
  if (i.noOverlap && i.friendUids.every((f) => i.noOverlap?.includes(f))) return { kind: 'noHours' };
  const midnight = DateTime.fromMillis(now, { zone: me.timeZone }).plus({ days: 1 }).startOf('day').toMillis();
  if (availabilityIntervals(me.availability, me.timeZone, now, midnight).length === 0) return { kind: 'hoursOver' };
  return me.rhythm && me.rhythm !== 'daily' ? { kind: 'waiting', someDay: true } : { kind: 'waiting' };
};
