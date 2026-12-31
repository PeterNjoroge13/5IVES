import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';
import type { z } from 'zod';
import { api, devApi, type ApiName, type ApiOutput, type AppErrorCode } from '@app/shared';
import { deleteAccount } from './core/account';
import { answerCall, declineCall, hangUp, markConnected, voteExtend } from './core/calls';
import type { Ctx } from './core/ctx';
import { AppError } from './core/errors';
import {
  blockUser,
  createInvite,
  listBlocked,
  previewInvite,
  redeemInvite,
  removeFriend,
  reportUser,
  respondToFriendRequest,
  setFriendFrequency,
  unblockUser,
} from './core/friends';
import {
  completeOnboarding,
  getSharedHours,
  registerDevice,
  setPaused,
  skipToday,
  unregisterDevice,
  updateAvailability,
  updateProfile,
} from './core/people';
import { startCallback, tryFallback } from './core/rings';
import { devFillHistory, devRingMe, devShowRecap, devTick } from './dev/dev';

type Input<N extends ApiName> = z.output<(typeof api)[N]>;
type Handlers = {
  [N in Exclude<ApiName, 'previewInvite'>]: (ctx: Ctx, uid: string, input: Input<N>) => Promise<ApiOutput[N]>;
} & {
  previewInvite: (
    ctx: Ctx,
    uid: string | null,
    input: Input<'previewInvite'>,
  ) => Promise<ApiOutput['previewInvite']>;
};

export const handlers: Handlers = {
  completeOnboarding,
  updateProfile,
  updateAvailability,
  setPaused,
  skipToday,
  createInvite,
  previewInvite,
  redeemInvite,
  respondToFriendRequest,
  removeFriend,
  setFriendFrequency,
  getSharedHours,
  registerDevice,
  unregisterDevice,
  answerCall,
  declineCall,
  markConnected,
  voteExtend,
  hangUp,
  tryFallback,
  startCallback,
  blockUser,
  unblockUser,
  listBlocked,
  reportUser,
  deleteAccount,
};
export const devHandlers = { devRingMe, devFillHistory, devShowRecap, devTick };
export type DevName = keyof typeof devHandlers;

const STATUS: Partial<Record<AppErrorCode, FunctionsErrorCode>> = {
  signedOut: 'unauthenticated',
  invalid: 'invalid-argument',
  notAllowed: 'permission-denied',
  notFound: 'not-found',
  slowDown: 'resource-exhausted',
  unexpected: 'internal',
};
const toHttps = (e: AppError) =>
  new HttpsError(STATUS[e.code] ?? 'failed-precondition', e.message, { code: e.code });

/**
 * The one door every call from the app comes through: signed in, well-formed, and any error turned
 * into plain words. Details of unexpected errors stay in the server log.
 */
export const invoke = async (
  getCtx: () => Ctx,
  name: ApiName | DevName,
  uid: string | null,
  data: unknown,
): Promise<unknown> => {
  try {
    const isDev = name in devHandlers;
    const ctx = getCtx();
    if (isDev && !ctx.isLocal) throw new AppError('notAllowed');
    if (!uid && name !== 'previewInvite' && name !== 'devTick') throw new AppError('signedOut');
    const schema = { ...api, ...devApi }[name];
    // Messages written in the schema win. Zod's own wording is replaced.
    const plain = new AppError('invalid').message;
    const input = schema.safeParse(data ?? {}, { error: () => plain });
    if (!input.success) throw new AppError('invalid', input.error.issues[0]?.message ?? plain);
    const run = { ...handlers, ...devHandlers }[name] as (
      ctx: Ctx,
      uid: string | null,
      input: unknown,
    ) => Promise<unknown>;
    return await run(ctx, uid, input.data);
  } catch (e) {
    if (e instanceof AppError) throw toHttps(e);
    console.error(`${name} failed`, e);
    throw toHttps(new AppError('unexpected'));
  }
};
