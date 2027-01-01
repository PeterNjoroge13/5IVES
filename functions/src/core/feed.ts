import {
  BOARD_DAYS,
  buildFeed,
  DELETED_UID,
  NO_FEED,
  otherMember,
  pairId,
  type CallDoc,
  type Feed,
  type FriendshipDoc,
  type UserDoc,
} from '@app/shared';
import type { Ctx } from './ctx';
import { at, chunks } from './db';
import { DAY, HOUR, useLimit } from './limits';
import { requireUser } from './people';

/** As many as Firestore takes in one "any of these" question. */
const PER_QUERY = 30;
const MAX_CALLS_PER_QUERY = 1000;

/**
 * Worked out fresh each time, from what is true now. So leaving the feed, unfriending or blocking
 * takes effect at once, for past calls too. It answers with IDs only: names and photos of friends are
 * already in the app, and someone who isn't a friend comes back as nothing at all.
 */
export const getFeed = async (ctx: Ctx, uid: string): Promise<Feed> => {
  const me = await requireUser(ctx, uid);
  if (me.inFeed === false) return NO_FEED;
  await useLimit(ctx, { key: `feed_${uid}`, uids: [uid], max: 60, windowMs: HOUR });
  const { db } = ctx;
  const r = at(db);
  const now = ctx.now();
  const friends = (
    await db.collection('friendships').where('members', 'array-contains', uid).where('status', '==', 'accepted').get()
  ).docs.map((d) => otherMember((d.data() as FriendshipDoc).members, uid));

  const found = await Promise.all(
    chunks([uid, ...friends], PER_QUERY).map((group) =>
      db
        .collection('calls')
        .where('members', 'array-contains-any', group)
        // Two days more than it shows, because days start at different times around the world.
        .where('endedAt', '>=', now - (BOARD_DAYS + 2) * DAY)
        .orderBy('endedAt', 'desc')
        .limit(MAX_CALLS_PER_QUERY)
        .get(),
    ),
  );
  const calls = new Map<string, CallDoc>();
  for (const d of found.flatMap((s) => s.docs)) {
    const c = d.data() as CallDoc;
    if (c.counted && !c.members.includes(DELETED_UID)) calls.set(d.id, c);
  }
  const people = [...new Set([...calls.values()].flatMap((c) => c.members))];
  const pairs = [...new Map([...calls.values()].map((c) => [pairId(...c.members), c.members])).values()];
  const [users, friendships] = await Promise.all([
    Promise.all(chunks(people, 100).map((g) => db.getAll(...g.map((p) => r.user(p)), { fieldMask: ['inFeed', 'timeZone'] }))),
    Promise.all(chunks(pairs, 100).map((g) => db.getAll(...g.map(([a, b]) => r.friendship(a, b)), { fieldMask: ['status'] }))),
  ]);
  const inFeed = new Map<string, string>();
  for (const s of users.flat()) {
    const u = s.data() as Pick<UserDoc, 'inFeed' | 'timeZone'> | undefined;
    if (u && u.inFeed !== false) inFeed.set(s.id, u.timeZone);
  }
  return buildFeed({
    viewer: uid,
    zone: me.timeZone,
    friends: new Set(friends),
    calls: [...calls.values()],
    inFeed,
    pairs: new Set(friendships.flat().filter((s) => s.get('status') === 'accepted').map((s) => s.id)),
    now,
  });
};
