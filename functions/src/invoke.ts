import { HttpsError, type FunctionsErrorCode } from 'firebase-functions/v2/https';
import type { z } from 'zod';
import { api, devApi, type ApiName, type ApiOutput, type AppErrorCode } from '@app/shared';
import { deleteAccount } from './core/account';
import { answerCall, declineCall, hangUp, markConnected, voteExtend } from './core/calls';
import type { Ctx } from './core/ctx';
import { exportMyData } from './core/export';
import { AppError } from './core/errors';
import { getFeed } from './core/feed';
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
  setFriendNote,
  unblockUser,
} from './core/friends';
import {
  checkUsername,
  confirmPhone,
  findPerson,
  matchContacts,
  removePhone,
  requestFriend,
  setFindable,
  setUsername,
  startPhone,
} from './core/finding';
import {
  completeOnboarding,
  getSharedHours,
  registerDevice,
  setInFeed,
  setPaused,
  setRhythm,
  skipToday,
  unregisterDevice,
  updateAvailability,
  updateProfile,
} from './core/people';
import { nextStarter } from './core/starters';
import { startCallback, tryFallback } from './core/rings';
import { isSuspended } from './core/safety';
import { devFillHistory, devRingMe, devShowRecap, devTick } from './dev/dev';
import { makeThrottle, PER_MINUTE } from './throttle';

type Input<N extends ApiName> = z.output<(typeof api)[N]>;
type SignedOut = 'previewInvite' | 'reportProblem';
type Handlers = {
  [N in Exclude<ApiName, SignedOut>]: (ctx: Ctx, uid: string, input: Input<N>) => Promise<ApiOutput[N]>;
} & {
  [N in SignedOut]: (ctx: Ctx, uid: string | null, input: Input<N>) => Promise<ApiOutput[N]>;
};

/** Goes to the log, which forgets after 30 days. Who it happened to is left out on purpose. */
const reportProblem = async (_: Ctx, __: string | null, i: Input<'reportProblem'>) => {
  console.error('APP PROBLEM', i);
  return { ok: true } as const;
};

export const handlers: Handlers = {
  completeOnboarding,
  updateProfile,
  checkUsername,
  setUsername,
  setFindable,
  startPhone,
  confirmPhone,
  removePhone,
  findPerson,
  matchContacts,
  requestFriend,
  updateAvailability,
  setRhythm,
  setPaused,
  skipToday,
  createInvite,
  previewInvite,
  redeemInvite,
  respondToFriendRequest,
  removeFriend,
  setFriendFrequency,
  setFriendNote,
  setInFeed,
  getFeed,
  getSharedHours,
  registerDevice,
  unregisterDevice,
  answerCall,
  declineCall,
  markConnected,
  voteExtend,
  nextStarter,
  hangUp,
  tryFallback,
  startCallback,
  blockUser,
  unblockUser,
  listBlocked,
  reportUser,
  exportMyData,
  reportProblem,
  deleteAccount,
};
export const devHandlers = { devRingMe, devFillHistory, devShowRecap, devTick };
export type DevName = keyof typeof devHandlers;

const STATUS: Partial<Record<AppErrorCode, FunctionsErrorCode>> = {
  closed: 'permission-denied',
  signedOut: 'unauthenticated',
  invalid: 'invalid-argument',
  notAllowed: 'permission-denied',
  notFound: 'not-found',
  slowDown: 'resource-exhausted',
  unexpected: 'internal',
};
const toHttps = (e: AppError) =>
  new HttpsError(STATUS[e.code] ?? 'failed-precondition', e.message, { code: e.code });

const SIGNED_OUT: readonly string[] = ['previewInvite', 'reportProblem', 'devTick'];
const throttle = makeThrottle();

/**
 * The one door every call from the app comes through: signed in, well-formed, and any error turned
 * into plain words. Details of unexpected errors stay in the server log.
 */
export const invoke = async (
  getCtx: () => Ctx,
  name: ApiName | DevName,
  uid: string | null,
  data: unknown,
  /** Where the request came from. Only used to slow down floods, and never stored. */
  address = 'unknown',
): Promise<unknown> => {
  try {
    const isDev = name in devHandlers;
    const ctx = getCtx();
    if (isDev && !ctx.isLocal) throw new AppError('notAllowed');
    if (!isDev) {
      throttle(uid ? `u:${uid}` : `a:${address}`, uid ? PER_MINUTE.person : PER_MINUTE.stranger, ctx.now());
      if (name === 'reportProblem') throttle(`p:${uid ?? address}`, PER_MINUTE.reportProblem, ctx.now());
    }
    if (!uid && !SIGNED_OUT.includes(name)) throw new AppError('signedOut');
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
    if (uid && !isDev && (await isSuspended(ctx, uid))) throw new AppError('closed');
    return await run(ctx, uid, input.data);
  } catch (e) {
    if (e instanceof AppError) throw toHttps(e);
    console.error(`${name} failed`, e);
    throw toHttps(new AppError('unexpected'));
  }
};
