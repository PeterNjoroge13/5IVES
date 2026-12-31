import type { Transaction } from 'firebase-admin/firestore';
import type { Ctx } from './ctx';
import { AppError } from './errors';

/** rateLimits/{key}: server only. `uids` lets account deletion find them. */
interface RateLimitDoc {
  uids: string[];
  windowStart: number;
  count: number;
}
export interface Limit {
  key: string;
  uids: string[];
  max: number;
  windowMs: number;
}
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Reads now, and returns a function that records the use, so callers can finish their reads first. */
export const checkLimit = async (ctx: Ctx, tx: Transaction, l: Limit): Promise<() => void> => {
  const ref = ctx.db.doc(`rateLimits/${l.key}`);
  const now = ctx.now();
  const old = (await tx.get(ref)).data() as RateLimitDoc | undefined;
  const fresh = !old || now - old.windowStart >= l.windowMs;
  if (!fresh && old.count >= l.max) throw new AppError('slowDown');
  return () => {
    tx.set(ref, {
      uids: l.uids,
      windowStart: fresh ? now : old.windowStart,
      count: fresh ? 1 : old.count + 1,
    });
  };
};

export const useLimit = (ctx: Ctx, l: Limit): Promise<void> =>
  ctx.db.runTransaction(async (tx) => (await checkLimit(ctx, tx, l))());
