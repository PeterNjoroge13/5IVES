import type { TokenMessage } from 'firebase-admin/messaging';
import type { IncomingCall, Note, StopRinging } from '../core/ctx';

/**
 * The shapes expo-callkit-telecom 1.0.2 reads natively, before any of our code runs.
 * iPhone: IncomingCallEvent.swift. Android: ExpoCallKitTelecomMessagingService.kt.
 */
export const incomingCallEvent = (p: IncomingCall) => ({
  eventId: p.eventId,
  serverCallId: p.callId,
  hasVideo: false,
  supportsHolding: false,
  supportsDTMF: false,
  startedAt: new Date(p.ringingAt).toISOString(),
  caller: {
    id: p.caller.id,
    displayName: p.caller.displayName,
    // Inline pictures are far too big for a push, which may hold 4 KB.
    ...(p.caller.photoURL?.startsWith('https://') && p.caller.photoURL.length < 1000
      ? { avatarUrl: p.caller.photoURL }
      : {}),
  },
  metadata: { kind: p.kind, ringExpiresAt: p.ringExpiresAt },
});

export interface ApnsRequest {
  headers: Record<string, string>;
  body: string;
}

/** The only VoIP push there is. iOS stops delivering them to apps that send any other kind. */
export const apnsIncomingCall = (p: IncomingCall, bundleId: string): ApnsRequest => ({
  headers: {
    'apns-topic': `${bundleId}.voip`,
    'apns-push-type': 'voip',
    'apns-priority': '10',
    // After this moment the ring is over, so a late delivery would only confuse.
    'apns-expiration': String(Math.floor(p.ringExpiresAt / 1000)),
  },
  body: JSON.stringify({ incomingCall: incomingCallEvent(p) }),
});

/** Quiet: no sound, and it doesn't light up the screen. */
export const apnsNote = (n: Note, bundleId: string, now: number): ApnsRequest => ({
  headers: {
    'apns-topic': bundleId,
    'apns-push-type': 'alert',
    'apns-priority': '5',
    'apns-expiration': String(Math.floor(now / 1000) + 12 * 3600),
  },
  // expo-notifications hands `body` to the app as the notification's data.
  body: JSON.stringify({
    aps: { alert: { title: n.title, body: n.body }, 'interruption-level': 'passive' },
    body: { link: n.link },
  }),
});

export const fcmIncomingCall = (token: string, p: IncomingCall, now: number): TokenMessage => ({
  token,
  data: { messageType: 'incomingCall', incomingCall: JSON.stringify(incomingCallEvent(p)) },
  android: { priority: 'high', ttl: Math.max(0, p.ringExpiresAt - now) },
});

/** Never says "declined": only that it was picked up elsewhere, or nothing at all. */
export const fcmCallEnded = (token: string, p: StopRinging): TokenMessage => ({
  token,
  data: {
    messageType: 'callEnded',
    callEnded: JSON.stringify({
      eventId: p.eventId,
      serverCallId: p.callId,
      ...(p.answeredElsewhere ? { reason: 'answeredElsewhere' } : {}),
    }),
  },
  android: { priority: 'high', ttl: 60_000 },
});

export const fcmNote = (token: string, n: Note): TokenMessage => ({
  token,
  notification: { title: n.title, body: n.body },
  data: { link: n.link },
  android: { priority: 'normal', ttl: 12 * 3_600_000 },
});
