import type { AppConfigDoc, UserDoc } from '@app/shared';
import { currentCallId, endCallNow } from './calls';
import type { Ctx } from './ctx';
import { at, eachSafely } from './db';
import type { ReportDoc } from './friends';
import { cancelPlanned } from './rings';

/** suspensions/{uid}: server only. While it exists, nothing the app sends for this person is accepted. */
const suspension = (ctx: Ctx, uid: string) => ctx.db.doc(`suspensions/${uid}`);
export const isSuspended = async (ctx: Ctx, uid: string): Promise<boolean> => (await suspension(ctx, uid).get()).exists;

/** Closes an account at once. A call they are on ends within a minute. A sign-in already handed out would otherwise keep working for up to an hour. */
export const suspend = async (ctx: Ctx, uid: string, why: string): Promise<void> => {
  await suspension(ctx, uid).set({ at: ctx.now(), why, callOpen: true });
  await ctx.auth.updateUser(uid, { disabled: true });
  await ctx.auth.revokeRefreshTokens(uid);
  const user = at(ctx.db).user(uid);
  // Off for good, so no friend is paired with someone who can't pick up.
  if ((await user.get()).exists) await user.update({ ringsPaused: true, pausedUntil: null });
  await cancelPlanned(ctx, uid);
};

/**
 * Every minute, on the server: ends the call of anyone just suspended. The admin script can't, because only the
 * server may close the audio room.
 */
export const endSuspendedCalls = async (ctx: Ctx): Promise<void> => {
  const fresh = await ctx.db.collection('suspensions').where('callOpen', '==', true).get();
  await eachSafely('Ending the call of a closed account', fresh.docs, async (d) => {
    const call = await currentCallId(ctx, d.id);
    if (call) await endCallNow(ctx, d.id, call);
    await d.ref.update({ callOpen: false });
  });
};

/** They come back on a break, and turn calls on themselves when they want to. */
export const restore = async (ctx: Ctx, uid: string): Promise<void> => {
  await ctx.auth.updateUser(uid, { disabled: false });
  await suspension(ctx, uid).delete();
};

export interface OpenReport extends ReportDoc {
  id: string;
  aboutName: string;
  /** How many reports there are about this person, handled ones included. */
  total: number;
}
export const openReports = async (ctx: Ctx): Promise<OpenReport[]> => {
  const all = (await ctx.db.collection('reports').get()).docs.map((d) => ({ id: d.id, ...(d.data() as ReportDoc) }));
  const open = all.filter((r) => !r.handledAt).sort((a, b) => a.createdAt - b.createdAt);
  return Promise.all(
    open.map(async (r) => ({
      ...r,
      aboutName: ((await at(ctx.db).user(r.about).get()).data() as UserDoc | undefined)?.displayName ?? 'Account deleted',
      total: all.filter((o) => o.about === r.about).length,
    })),
  );
};
export const markHandled = async (ctx: Ctx, id: string, outcome: string): Promise<void> => {
  await ctx.db.doc(`reports/${id}`).update({ handledAt: ctx.now(), outcome });
};

export const oneReport = async (ctx: Ctx, id: string): Promise<(ReportDoc & { id: string }) | null> => {
  const d = await ctx.db.doc(`reports/${id}`).get();
  return d.exists ? { id, ...(d.data() as ReportDoc) } : null;
};

/** Takes down a picture, or a name, that breaks the rules. The account stays open, and they can pick another. */
export const takeDown = async (ctx: Ctx, uid: string, what: 'photo' | 'name'): Promise<void> => {
  const r = at(ctx.db);
  const change = what === 'photo' ? { photoURL: null } : { displayName: 'Friend' };
  const batch = ctx.db.batch();
  batch.update(r.user(uid), change);
  batch.update(r.profile(uid), change);
  await batch.commit();
};

/** Apps older than this ask to be updated and do nothing else. */
export const setMinVersion = async (ctx: Ctx, platform: 'ios' | 'android' | 'web', version: string): Promise<void> => {
  await ctx.db.doc('config/app').set({ minVersion: { [platform]: version } } satisfies AppConfigDoc, { merge: true });
};
