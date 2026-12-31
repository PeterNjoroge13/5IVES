import { DateTime } from 'luxon';
import { firstInstantOf } from './time';
import { DELETED_NAME, DELETED_UID, otherMember, type CallDoc, type Millis, type RecapDoc } from './types';

/** The month before the one this person is in now, as "yyyy-MM". */
export const previousMonth = (now: Millis, zone: string): string =>
  DateTime.fromMillis(now, { zone }).startOf('month').minus({ days: 1 }).toFormat('yyyy-MM');

export const monthRange = (month: string, zone: string): { start: Millis; end: Millis } => {
  const first = DateTime.fromISO(`${month}-01`, { zone: 'utc' });
  const startOf = (d: DateTime) => firstInstantOf({ year: d.year, month: d.month, day: 1 }, zone).toMillis();
  return { start: startOf(first), end: startOf(first.plus({ months: 1 })) };
};

export const isRecapDay = (now: Millis, zone: string): boolean => DateTime.fromMillis(now, { zone }).day === 1;

type RecapCall = Pick<CallDoc, 'members' | 'connectedAt' | 'counted' | 'durationSeconds' | 'gapDays'>;

/** Returns null when there is nothing nice to say. There is never a sad recap. */
export const buildRecap = (
  uid: string,
  month: string,
  zone: string,
  calls: RecapCall[],
  names: Record<string, string>,
  now: Millis,
): RecapDoc | null => {
  const { start, end } = monthRange(month, zone);
  const mine = calls.filter(
    (c) => c.counted && c.connectedAt !== null && c.connectedAt >= start && c.connectedAt < end && c.members.includes(uid),
  );
  if (!mine.length) return null;
  const nameOf = (id: string) => names[id] ?? (id === DELETED_UID ? DELETED_NAME : 'A friend');
  const by = new Map<string, { calls: number; seconds: number }>();
  let gap: RecapDoc['longestGap'] = null;
  for (const c of mine) {
    const friend = otherMember(c.members, uid);
    const t = by.get(friend) ?? { calls: 0, seconds: 0 };
    by.set(friend, { calls: t.calls + 1, seconds: t.seconds + c.durationSeconds });
    if (c.gapDays !== null && c.gapDays > 0 && (!gap || c.gapDays > gap.days))
      gap = { uid: friend, displayName: nameOf(friend), days: c.gapDays };
  }
  const people = [...by]
    .map(([id, t]) => ({ uid: id, displayName: nameOf(id), ...t }))
    .sort((a, b) => b.calls - a.calls || b.seconds - a.seconds || (a.uid < b.uid ? -1 : 1));
  return {
    uid,
    month,
    createdAt: now,
    totalCalls: mine.length,
    totalSeconds: mine.reduce((s, c) => s + c.durationSeconds, 0),
    people,
    peopleUids: people.map((p) => p.uid),
    mostCalled: (people[0] as { uid: string }).uid,
    longestGap: gap,
  };
};
