import { isOver, otherMember, pickStarter, type ApiInput } from '@app/shared';
import type { Ctx } from './ctx';
import { at } from './db';
import { AppError } from './errors';

/** Puts one conversation starter on both screens, and remembers it for both so it won't come up again. */
export const nextStarter = async (ctx: Ctx, uid: string, i: ApiInput<'nextStarter'>) => {
  const r = at(ctx.db);
  await ctx.db.runTransaction(async (tx) => {
    const call = (await tx.get(r.call(i.callId))).data();
    if (!call?.members.includes(uid)) throw new AppError('notFound');
    // Just ended, or the other person tapped first and there's already a new one.
    if (isOver(call) || call.connectedAt === null || (call.starter ?? null) !== i.after) return;
    const friendUid = otherMember(call.members, uid);
    const [me, friend] = await Promise.all([tx.get(r.user(uid)), tx.get(r.user(friendUid))]);
    const mine = me.data()?.startersSeen ?? [];
    const theirs = friend.data()?.startersSeen ?? [];
    const { pick, startAgain } = pickStarter({ asker: mine, friend: theirs, now: i.after }, ctx.rng);
    tx.update(r.call(i.callId), { starter: pick });
    if (me.exists) tx.update(me.ref, { startersSeen: [...(startAgain ? [] : mine), pick] });
    if (friend.exists && !theirs.includes(pick)) tx.update(friend.ref, { startersSeen: [...theirs, pick] });
  });
  return { ok: true } as const;
};
