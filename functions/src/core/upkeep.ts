import type { Query } from 'firebase-admin/firestore';
import { LIMITS } from '@app/shared';
import type { Ctx } from './ctx';
import { chunks } from './db';
import { DAY } from './limits';

/** Planning data must outlive the longest look back, which is a week for people who want fewer calls. */
const KEEP_MS = 14 * DAY;
const PER_RUN = 2000;

const clear = async (ctx: Ctx, old: Query): Promise<number> => {
  const docs = (await old.limit(PER_RUN).select().get()).docs;
  for (const group of chunks(docs, 400)) {
    const batch = ctx.db.batch();
    for (const d of group) batch.delete(d.ref);
    await batch.commit();
  }
  return docs.length;
};

/** Hourly. Deletes what nobody needs any more. Whatever doesn't fit in one run is left for the next. */
export const tidy = async (ctx: Ctx): Promise<number> => {
  const now = ctx.now();
  const c = (name: string) => ctx.db.collection(name);
  const jobs = [
    c('invites').where('expiresAt', '<', now),
    c('scheduledRings').where('scheduledFor', '<', now - KEEP_MS),
    c('dailySlots').where('scheduledFor', '<', now - KEEP_MS),
    c('usernames').where('releasedAt', '<', now - LIMITS.usernameHoldMs),
    c('declines').where('at', '<', now - LIMITS.declineMs),
    // The longest limit lasts a day.
    c('rateLimits').where('windowStart', '<', now - 2 * DAY),
  ];
  const results = await Promise.allSettled(jobs.map((q) => clear(ctx, q)));
  let gone = 0;
  for (const r of results)
    if (r.status === 'fulfilled') gone += r.value;
    else console.error('Part of the tidy-up failed', r.reason);
  return gone;
};
