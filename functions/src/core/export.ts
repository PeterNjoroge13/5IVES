import { otherMember, type CallDoc, type FriendshipDoc, type InviteDoc, type PublicProfile, type RecapDoc } from '@app/shared';
import type { Ctx } from './ctx';
import { at, chunks } from './db';
import { listBlocked, type ReportDoc } from './friends';
import { DAY, useLimit } from './limits';
import { requireUser } from './people';

const when = (ms: number | null | undefined) => (ms == null ? null : new Date(ms).toISOString());

/**
 * Everything kept about one person, in a file they can read. It holds nothing another person kept private,
 * and nothing about a five that is still to come.
 */
export const exportMyData = async (ctx: Ctx, uid: string): Promise<{ file: string }> => {
  const me = await requireUser(ctx, uid);
  await useLimit(ctx, { key: `export_${uid}`, uids: [uid], max: 5, windowMs: DAY });
  const { db } = ctx;
  const has = (name: string) => db.collection(name).where('members', 'array-contains', uid).get();
  const [account, friendships, prefs, calls, recaps, invites, devices, reports, blocked] = await Promise.all([
    ctx.auth.getUser(uid).catch(() => null),
    has('friendships'),
    db.collection(`friendPrefs/${uid}/friends`).get(),
    has('calls'),
    db.collection('recaps').where('uid', '==', uid).get(),
    db.collection('invites').where('createdBy', '==', uid).get(),
    db.collection(`users/${uid}/devices`).get(),
    db.collection('reports').where('reporter', '==', uid).get(),
    listBlocked(ctx, uid),
  ]);
  const past = calls.docs.map((d) => ({ id: d.id, ...(d.data() as CallDoc) })).filter((c) => c.endedAt !== null);
  const ids = [
    ...new Set([
      ...friendships.docs.map((d) => otherMember((d.data() as FriendshipDoc).members, uid)),
      ...past.map((c) => otherMember(c.members, uid)),
    ]),
  ];
  const names = new Map<string, string>();
  for (const group of chunks(ids, 100))
    (await db.getAll(...group.map((id) => at(db).profile(id)))).forEach((p, i) => {
      names.set(group[i] as string, (p.data() as PublicProfile | undefined)?.displayName ?? 'A past friend');
    });
  const pref = new Map(prefs.docs.map((d) => [d.id, d.data()]));
  const data = {
    madeAt: when(ctx.now()),
    account: {
      email: account?.email ?? null,
      signInWith: account?.providerData.map((p) => p.providerId) ?? [],
      joined: when(me.createdAt),
    },
    profile: { name: me.displayName, username: me.username ?? null, photo: me.photoURL, color: me.tint ?? null, confirmedAdult: me.isAdultConfirmed },
    settings: {
      timeZone: me.timeZone,
      hours: me.availability,
      phoneNumberEndsIn: me.phone?.end ?? null,
      friendsCanFindMeBy: { username: me.findByUsername !== false, phoneNumber: !!me.phone && me.findByPhone !== false },
      conversationStartersSeen: (me.startersSeen ?? []).length,
      inFriendsFeed: me.inFeed !== false,
      howOften: me.rhythm ?? 'daily',
      notifications: me.notificationsEnabled,
      onABreak: me.ringsPaused,
      breakUntil: when(me.pausedUntil),
    },
    friends: friendships.docs.map((d) => {
      const f = d.data() as FriendshipDoc;
      const id = otherMember(f.members, uid);
      return {
        name: names.get(id),
        status: f.status,
        since: when(f.createdAt),
        lastTalked: when(f.lastTalkedAt),
        calls: f.totalCalls,
        minutes: Math.round(f.totalSeconds / 60),
        weeksInARow: f.weekStreak,
        howOften: pref.get(id)?.frequency ?? 'normal',
        note: pref.get(id)?.note ?? '',
      };
    }),
    calls: past
      .sort((a, b) => b.ringingAt - a.ringingAt)
      .map((c) => ({ with: names.get(otherMember(c.members, uid)), at: when(c.ringingAt), seconds: c.durationSeconds, talked: c.outcome === 'talked' })),
    recaps: recaps.docs.map((d) => {
      const { month, totalCalls, totalSeconds, people } = d.data() as RecapDoc;
      return { month, calls: totalCalls, minutes: Math.round(totalSeconds / 60), people: people.map((p) => p.displayName) };
    }),
    invites: invites.docs.map((d) => {
      const i = d.data() as InviteDoc;
      return { made: when(i.createdAt), runsOut: when(i.expiresAt), used: i.useCount };
    }),
    phones: devices.docs.map((d) => ({ kind: d.get('platform') as string, lastSeen: when(d.get('updatedAt') as number) })),
    blocked: blocked.people.map((p) => p.displayName),
    reports: reports.docs.map((d) => {
      const r = d.data() as ReportDoc;
      return { reason: r.reason, details: r.details, at: when(r.createdAt) };
    }),
  };
  return { file: JSON.stringify(data, null, 2) };
};
