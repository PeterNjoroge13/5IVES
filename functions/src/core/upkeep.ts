import type { Query } from 'firebase-admin/firestore';
import { LIMITS } from '@app/shared';
import type { Ctx } from './ctx';
import { chunks } from './db';
import { DAY, MINUTE } from './limits';

/** Planning data must outlive the longest look back, which is a week for people who want fewer calls. */
const KEEP_MS = 14 * DAY;
const PER_RUN = 2000;

/** ops/heartbeat: server only. When each regular job last got through, so a stopped schedule can be noticed. */
export type Job = 'plan' | 'minute' | 'hour';
const heartbeat = (ctx: Ctx) => ctx.db.doc('ops/heartbeat');
export const beat = async (ctx: Ctx, job: Job): Promise<void> => void (await heartbeat(ctx).set({ [job]: ctx.now() }, { merge: true }));

const EXPECTED_MS: Record<Job, number> = { minute: 5 * MINUTE, plan: 40 * MINUTE, hour: 130 * MINUTE };
export interface ServerStatus {
  jobs: { job: Job; last: number | null; late: boolean }[];
  openReports: number;
  /** Longest wait first. */
  oldestReportAt: number | null;
  /** How many calls are going on. Never who, and never anything about rings still to come. */
  liveCalls: number;
  accounts: number;
}
/** For `npm run admin -- status`. */
export const serverStatus = async (ctx: Ctx): Promise<ServerStatus> => {
  const now = ctx.now();
  const [beats, reports, live, accounts] = await Promise.all([
    heartbeat(ctx).get(),
    ctx.db.collection('reports').select('createdAt', 'handledAt').get(),
    ctx.db.collection('calls').where('status', 'in', ['ringing', 'connecting', 'active']).count().get(),
    ctx.db.collection('users').count().get(),
  ]);
  const open = reports.docs.filter((d) => !d.get('handledAt')).map((d) => d.get('createdAt') as number);
  return {
    jobs: (Object.keys(EXPECTED_MS) as Job[]).map((job) => {
      const last = (beats.get(job) as number | undefined) ?? null;
      return { job, last, late: last === null || now - last > EXPECTED_MS[job] };
    }),
    openReports: open.length,
    oldestReportAt: open.length ? Math.min(...open) : null,
    liveCalls: live.data().count,
    accounts: accounts.data().count,
  };
};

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
