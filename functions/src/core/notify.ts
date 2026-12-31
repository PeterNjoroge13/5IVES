import type { Ctx, Device, Note, PushResult } from './ctx';
import { at, devicesOf } from './db';

/** Sends to one person's devices, then forgets any token that no longer exists. Never throws. */
export const pushTo = async (
  ctx: Ctx,
  uid: string,
  send: (devices: Device[]) => Promise<PushResult>,
  exceptDevice: string | null = null,
): Promise<void> => {
  try {
    const devices = (await devicesOf(ctx, uid)).filter((d) => d.deviceId !== exceptDevice);
    if (!devices.length) return;
    const { goneDevices, goneAlertTokens } = await send(devices);
    for (const id of goneAlertTokens) await at(ctx.db).device(uid, id).update({ alertToken: null });
    if (goneDevices.length) await removeDevices(ctx, uid, goneDevices, devices);
  } catch (e) {
    console.error('A push could not be sent', e);
  }
};

/** Drops devices and keeps users.hasDevice in step. `sent` guards against a token renewed meanwhile. */
export const removeDevices = (ctx: Ctx, uid: string, ids: string[], sent?: Device[]): Promise<void> =>
  ctx.db.runTransaction(async (tx) => {
    const r = at(ctx.db);
    const all = await tx.get(ctx.db.collection(`users/${uid}/devices`));
    const user = await tx.get(r.user(uid));
    const drop = all.docs.filter(
      (d) =>
        ids.includes(d.id) &&
        (!sent || sent.some((s) => s.deviceId === d.id && s.pushToken === d.get('pushToken'))),
    );
    for (const d of drop) tx.delete(d.ref);
    if (user.exists) tx.update(user.ref, { hasDevice: all.size - drop.length > 0 });
  });

export const sendNote = async (ctx: Ctx, uid: string, note: Note): Promise<void> => {
  const user = (await at(ctx.db).user(uid).get()).data();
  if (user?.notificationsEnabled) await pushTo(ctx, uid, (d) => ctx.push.note(d, note));
};
