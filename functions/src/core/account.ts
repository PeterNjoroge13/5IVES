import type { Query } from 'firebase-admin/firestore';
import {
  DELETED_NAME,
  DELETED_UID,
  isOver,
  otherMember,
  type CallDoc,
  type FriendshipDoc,
  type RecapDoc,
} from '@app/shared';
import { currentCallId, endCallNow } from './calls';
import type { Ctx } from './ctx';
import { at, chunks } from './db';
import { cancelPlanned } from './rings';

/**
 * Removes a person completely. Every step can be repeated, so if one fails they can simply try again.
 * The friendships go first: without them nothing new can be planned or rung.
 */
export const deleteAccount = async (ctx: Ctx, uid: string): Promise<{ ok: true }> => {
  const { db } = ctx;
  const r = at(db);

  const deleteAll = async (q: Query): Promise<void> => {
    const docs = (await q.get()).docs;
    for (const group of chunks(docs, 400)) {
      const batch = db.batch();
      for (const d of group) batch.delete(d.ref);
      await batch.commit();
    }
  };
  const has = (collection: string, field: string) =>
    db.collection(collection).where(field, 'array-contains', uid);
  const is = (collection: string, field: string) => db.collection(collection).where(field, '==', uid);

  const friendships = await has('friendships', 'members').get();
  const friends = friendships.docs.map((d) => otherMember((d.data() as FriendshipDoc).members, uid));
  for (const group of chunks(friends, 100)) {
    const batch = db.batch();
    for (const f of group) {
      batch.delete(r.pref(f, uid));
      batch.delete(r.friendship(uid, f));
    }
    await batch.commit();
  }
  await deleteAll(is('invites', 'createdBy'));
  await deleteAll(is('usernames', 'uid'));
  await deleteAll(is('phones', 'uid'));
  await deleteAll(has('declines', 'uids'));

  const current = await currentCallId(ctx, uid);
  if (current) await endCallNow(ctx, uid, current);
  await cancelPlanned(ctx, uid);
  await deleteAll(has('scheduledRings', 'members'));
  await deleteAll(is('dailySlots', 'uid'));
  await deleteAll(has('pairStats', 'members'));
  await deleteAll(is('blocks', 'blocker'));
  await deleteAll(is('blocks', 'blocked'));
  await deleteAll(has('rateLimits', 'uids'));
  await deleteAll(is('recaps', 'uid'));

  const calls = (await has('calls', 'members').get()).docs;
  for (const group of chunks(calls, 20))
    await Promise.all(
      group.map((d) =>
        db.runTransaction(async (tx) => {
          const call = (await tx.get(d.ref)).data() as CallDoc | undefined;
          // Both people may be leaving at once, so work from what is stored now.
          if (!call || !isOver(call)) return;
          const parts = await tx.get(d.ref.collection('private'));
          const swap = (id: string) => (id === uid ? DELETED_UID : id);
          tx.update(d.ref, {
            members: call.members.map(swap),
            startedBy: call.startedBy === null ? null : swap(call.startedBy),
          });
          for (const p of parts.docs) tx.delete(p.ref);
        }),
      ),
    );

  for (const d of (await has('recaps', 'peopleUids').get()).docs)
    await db.runTransaction(async (tx) => {
      const recap = (await tx.get(d.ref)).data() as RecapDoc | undefined;
      if (!recap) return;
      const people = recap.people.map((p) =>
        p.uid === uid ? { ...p, uid: DELETED_UID, displayName: DELETED_NAME } : p,
      );
      const gap = recap.longestGap;
      tx.update(d.ref, {
        people,
        peopleUids: people.map((p) => p.uid),
        mostCalled: recap.mostCalled === uid ? DELETED_UID : recap.mostCalled,
        longestGap: gap?.uid === uid ? { ...gap, uid: DELETED_UID, displayName: DELETED_NAME } : gap,
      });
    });

  // Free text may name them, so only the kind of problem is kept.
  for (const side of ['reporter', 'about'])
    for (const d of (await is('reports', side).get()).docs)
      await d.ref.update({ [side]: DELETED_UID, details: '', ...(side === 'about' && { seen: null }) });

  if (ctx.isLocal) {
    await deleteAll(db.collectionGroup('pushes').where('fromUid', '==', uid));
    await deleteAll(is('devFriends', 'friendUid'));
    await db.recursiveDelete(db.doc(`devOutbox/${uid}`));
  }
  await db.recursiveDelete(db.doc(`friendPrefs/${uid}`));
  await db.doc(`suspensions/${uid}`).delete();
  await r.profile(uid).delete();
  await db.recursiveDelete(r.user(uid));

  await ctx.auth.deleteUser(uid).catch((e: { code?: string }) => {
    if (e.code !== 'auth/user-not-found') throw e;
  });
  return { ok: true };
};
