import { DateTime } from 'luxon';
import {
  buildRecap,
  DELETED_NAME,
  DELETED_UID,
  isRecapDay,
  monthRange,
  otherMember,
  previousMonth,
  type CallDoc,
  type RecapDoc,
  type UserDoc,
} from '@app/shared';
import type { Ctx } from './ctx';
import { at, eachSafely } from './db';
import { sendNote } from './notify';

/** Saves one person's recap unless it's already there. Returns it if it was made just now. */
export const makeRecap = async (
  ctx: Ctx,
  uid: string,
  zone: string,
  month: string,
): Promise<RecapDoc | null> => {
  const r = at(ctx.db);
  const ref = r.recap(uid, month);
  if ((await ref.get()).exists) return null;
  const { start, end } = monthRange(month, zone);
  const calls = (
    await ctx.db
      .collection('calls')
      .where('members', 'array-contains', uid)
      .where('connectedAt', '>=', start)
      .where('connectedAt', '<', end)
      .get()
  ).docs.map((d) => d.data() as CallDoc);
  const friends = [...new Set(calls.map((c) => otherMember(c.members, uid)))].filter(
    (f) => f !== DELETED_UID,
  );
  const names: Record<string, string> = { [DELETED_UID]: DELETED_NAME };
  if (friends.length)
    (await ctx.db.getAll(...friends.map((f) => r.profile(f)))).forEach((p, i) => {
      const name = p.data()?.displayName;
      if (name) names[friends[i] as string] = name;
    });
  const recap = buildRecap(uid, month, zone, calls, names, ctx.now());
  if (!recap) return null;
  try {
    await ref.create(recap);
  } catch (e) {
    if ((e as { code?: number }).code === 6) return null; // Another run got there first.
    throw e;
  }
  return recap;
};

/** Hourly. On the 1st, from 9 in the morning where each person lives, so the note wakes nobody. */
export const makeRecaps = async (ctx: Ctx): Promise<void> => {
  const now = ctx.now();
  const users = await ctx.db.collection('users').where('onboardingComplete', '==', true).get();
  const due = users.docs.filter((d) => {
    const zone = (d.data() as UserDoc).timeZone;
    return isRecapDay(now, zone) && DateTime.fromMillis(now, { zone }).hour >= 9;
  });
  await eachSafely('A recap', due, async (d) => {
    const zone = (d.data() as UserDoc).timeZone;
    const recap = await makeRecap(ctx, d.id, zone, previousMonth(now, zone));
    if (!recap) return;
    const name = DateTime.fromISO(`${recap.month}-01`).toFormat('LLLL');
    await sendNote(ctx, d.id, {
      title: `Your ${name} is ready`,
      body: 'See who you kept up with.',
      link: `/recap/${recap.month}`,
    });
  });
};
