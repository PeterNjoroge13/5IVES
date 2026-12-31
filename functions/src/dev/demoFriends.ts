import { isOver, type CallState, type UserDoc } from '@app/shared';
import { applyEvent, loadCall } from '../core/calls';
import type { Ctx } from '../core/ctx';
import { at, eachSafely } from '../core/db';

/** devFriends/{callId_uid}: emulator only. A demo person who acts on their own during one call. */
export type DemoBehavior = 'answers' | 'answersAndExtends' | 'declines' | 'none';
interface DevFriend {
  callId: string;
  friendUid: string;
  behavior: DemoBehavior;
}

export const letDemoFriendAct = (ctx: Ctx, callId: string, friendUid: string, behavior: DemoBehavior) =>
  ctx.db.doc(`devFriends/${callId}_${friendUid}`).set({ callId, friendUid, behavior } satisfies DevFriend);

const REACT_MS = 2000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Does whatever this friend would do by now, through the same path as a real person. */
const step = async (ctx: Ctx, f: DevFriend): Promise<'waiting' | 'over'> => {
  const state: CallState | null = await ctx.db.runTransaction((tx) => loadCall(ctx, tx, f.callId), {
    readOnly: true,
  });
  if (!state || isOver(state.call)) {
    await ctx.db.doc(`devFriends/${f.callId}_${f.friendUid}`).delete();
    return 'over';
  }
  if (f.behavior === 'none') return 'waiting';
  const { call } = state;
  const me = state.parts[f.friendUid];
  const now = ctx.now();
  const send = (type: 'decline' | 'connected' | 'vote') =>
    applyEvent(ctx, f.callId, { type, uid: f.friendUid });
  if (
    call.status === 'ringing' &&
    me?.answeredAt === null &&
    me.declinedAt === null &&
    now >= call.ringingAt + REACT_MS
  ) {
    if (f.behavior === 'declines') await send('decline');
    else await applyEvent(ctx, f.callId, { type: 'answer', uid: f.friendUid, deviceId: 'demo-device' });
  } else if (call.status === 'connecting' && me?.connectedAt === null) await send('connected');
  else if (
    call.status === 'active' &&
    f.behavior === 'answersAndExtends' &&
    me?.votedAt === null &&
    call.promptAt !== null &&
    now >= call.promptAt + REACT_MS
  )
    await send('vote');
  return 'waiting';
};

/** Part of every devTick, in case the loop below was lost to an emulator restart. */
export const stepDemoFriends = async (ctx: Ctx): Promise<void> => {
  const all = await ctx.db.collection('devFriends').get();
  await eachSafely('A demo friend', all.docs, (d) => step(ctx, d.data() as DevFriend));
};

/** Runs beside one call until it's over. */
export const runDemoFriends = async (ctx: Ctx, callId: string): Promise<void> => {
  const members = (await at(ctx.db).call(callId).get()).data()?.members ?? [];
  // A demo person nobody is signed in as picks up by themselves. Anyone with a device is a real tester.
  for (const uid of members) {
    const user = (await at(ctx.db).user(uid).get()).data() as UserDoc | undefined;
    const known = await ctx.db.doc(`devFriends/${callId}_${uid}`).get();
    if (user?.demo && !user.hasDevice && !known.exists) await letDemoFriendAct(ctx, callId, uid, 'answers');
  }
  let mine = (await ctx.db.collection('devFriends').where('callId', '==', callId).get()).docs.map(
    (d) => d.data() as DevFriend,
  );
  while (mine.length) {
    const results = await Promise.all(mine.map((f) => step(ctx, f)));
    mine = mine.filter((_, i) => results[i] === 'waiting');
    if (mine.length) await sleep(500);
  }
};
