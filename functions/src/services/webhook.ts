import { TrackType, WebhookReceiver, type WebhookEvent } from 'livekit-server-sdk';
import { isOver } from '@app/shared';
import { applyEvent } from '../core/calls';
import type { Ctx } from '../core/ctx';

/** Throws unless LiveKit signed exactly these bytes. */
export const readWebhook = (
  rawBody: string,
  authHeader: string | undefined,
  apiKey: string,
  apiSecret: string,
) => new WebhookReceiver(apiKey, apiSecret).receive(rawBody, authHeader);

/** Older than this, a "they're here" is checked before it's believed. */
const STALE_MS = 10_000;

/** Someone counts as connected once their voice is in the room, not merely when they join. */
export const handleWebhook = async (ctx: Ctx, e: WebhookEvent): Promise<void> => {
  const callId = e.room?.name;
  const uid = e.participant?.identity;
  if (!callId || callId.includes('/') || !uid) return;

  if (e.event === 'track_published' && e.track?.type === TrackType.AUDIO) {
    // LiveKit tries again for a while when we don't answer. By then the person may have left, and counting them as
    // present would keep a dead call open.
    const sentAt = Number(e.createdAt) * 1000;
    if (sentAt && ctx.now() - sentAt > STALE_MS && !(await ctx.rooms.isStillThere(callId, uid, ''))) return;
    const done = await applyEvent(ctx, callId, { type: 'connected', uid });
    // A pass outlives a very short call, and joining would open the room again.
    if (done && isOver(done.state.call)) await ctx.rooms.close(done.state.call.roomName);
    return;
  }
  if (e.event === 'participant_left' || e.event === 'participant_connection_aborted') {
    // After a reconnect, the old connection's goodbye can arrive last.
    if (await ctx.rooms.isStillThere(callId, uid, e.participant?.sid ?? '')) return;
    await applyEvent(ctx, callId, { type: 'disconnected', uid });
  }
};
