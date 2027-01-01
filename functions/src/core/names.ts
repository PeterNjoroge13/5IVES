import type { Transaction } from 'firebase-admin/firestore';
import { isOfficial, LIMITS, type UsernameDoc } from '@app/shared';
import type { Ctx } from './ctx';
import { at } from './db';
import { AppError } from './errors';

export const isFree = (ctx: Ctx, uid: string, username: string, owner: UsernameDoc | undefined): boolean =>
  !isOfficial(username) &&
  (!owner ||
    owner.uid === uid ||
    (owner.releasedAt !== null && ctx.now() - owner.releasedAt >= LIMITS.usernameHoldMs));

/** Reads now, and returns a function that takes the name, so callers can finish their reads first. */
export const claimUsername = async (
  ctx: Ctx,
  tx: Transaction,
  uid: string,
  username: string,
  old: string | undefined,
): Promise<() => void> => {
  const r = at(ctx.db);
  if (!isFree(ctx, uid, username, (await tx.get(r.username(username))).data())) throw new AppError('usernameTaken');
  return () => {
    tx.set(r.username(username), { uid, releasedAt: null });
    if (old && old !== username) tx.set(r.username(old), { uid, releasedAt: ctx.now() });
  };
};
