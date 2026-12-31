import { z } from 'zod';
import { LIMITS } from './timing';
import { isValidTimeZone, minutesOf } from './time';
import { WEEKDAYS } from './types';

/** One schema per function the app can call, and the shape each one returns. */
const uid = z.string().min(1).max(128).regex(/^[^/_]+$/);
const callId = z.string().min(1).max(128).regex(/^[^/]+$/);
const deviceId = z.string().min(8).max(64).regex(/^[\w-]+$/);
const code = z.string().trim().min(8).max(40).regex(/^[A-Za-z0-9]+$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 18:00');
const endTime = z.union([time, z.literal('24:00')]);

export const timeWindowSchema = z
  .strictObject({ start: time, end: endTime })
  .refine((w) => minutesOf(w.start) !== minutesOf(w.end), 'The start and end are the same');
const dayWindows = z.array(timeWindowSchema).max(6);
export const availabilitySchema = z.strictObject(
  Object.fromEntries(WEEKDAYS.map((d) => [d, dayWindows])) as Record<(typeof WEEKDAYS)[number], typeof dayWindows>,
);
export const displayNameSchema = z.string().trim().min(1, 'Add your name').max(40, 'That name is a little long');
/** A small picture stored inline, or an https address from a sign-in provider. */
export const photoSchema = z
  .string()
  .max(LIMITS.photoMaxChars)
  .regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+|https:\/\/\S+)$/)
  .nullable();
const timeZone = z.string().max(64).refine(isValidTimeZone, 'Unknown time zone');
const none = z.strictObject({});
const byCall = z.strictObject({ callId });
const byFriend = z.strictObject({ friendUid: uid });

export const api = {
  completeOnboarding: z.strictObject({
    displayName: displayNameSchema,
    photoURL: photoSchema,
    timeZone,
    availability: availabilitySchema,
    isAdultConfirmed: z.literal(true, 'You need to be 18 or older'),
  }),
  updateProfile: z.strictObject({
    displayName: displayNameSchema.optional(),
    photoURL: photoSchema.optional(),
    timeZone: timeZone.optional(),
    notificationsEnabled: z.boolean().optional(),
  }),
  updateAvailability: z.strictObject({ availability: availabilitySchema }),
  setPaused: z.strictObject({ pause: z.enum(['off', 'day', 'week', 'indefinite']) }),
  skipToday: z.strictObject({ skip: z.boolean() }),
  createInvite: none,
  /** The only one that works signed out. */
  previewInvite: z.strictObject({ code }),
  redeemInvite: z.strictObject({ code }),
  respondToFriendRequest: z.strictObject({ friendUid: uid, accept: z.boolean() }),
  removeFriend: byFriend,
  setFriendFrequency: z.strictObject({ friendUid: uid, frequency: z.enum(['more', 'normal', 'less', 'never']) }),
  /** Which friends share no hours with me. Says nothing about pauses. */
  getSharedHours: none,
  registerDevice: z.strictObject({
    deviceId,
    platform: z.enum(['ios', 'android', 'web']),
    pushKind: z.enum(['apnsVoip', 'fcm', 'local']),
    pushToken: z.string().min(1).max(4096),
    alertToken: z.string().min(1).max(4096).nullable(),
  }),
  unregisterDevice: z.strictObject({ deviceId }),
  answerCall: z.strictObject({ callId, deviceId }),
  declineCall: byCall,
  markConnected: byCall,
  voteExtend: byCall,
  hangUp: byCall,
  tryFallback: z.strictObject({ callId, deviceId }),
  startCallback: z.strictObject({ friendUid: uid, deviceId }),
  blockUser: byFriend,
  unblockUser: byFriend,
  listBlocked: none,
  reportUser: z.strictObject({
    friendUid: uid,
    reason: z.enum(['harassment', 'inappropriate', 'impersonation', 'other']),
    details: z.string().trim().max(1000),
  }),
  deleteAccount: z.strictObject({ confirm: z.literal(true) }),
} as const;

export type ApiName = keyof typeof api;
export type ApiInput<N extends ApiName> = z.input<(typeof api)[N]>;

/** How to join the audio. `url` is null with the local stand-in. */
export interface AudioTicket {
  callId: string;
  token: string;
  url: string | null;
  roomName: string;
}
interface Ok {
  ok: true;
}
export interface ApiOutput {
  completeOnboarding: Ok;
  updateProfile: Ok;
  updateAvailability: Ok;
  setPaused: Ok;
  skipToday: Ok;
  createInvite: { code: string; url: string; expiresAt: number };
  previewInvite: { valid: boolean; displayName: string | null; photoURL: string | null };
  redeemInvite: { friendUid: string; displayName: string; status: 'pending' | 'accepted' };
  respondToFriendRequest: Ok;
  removeFriend: Ok;
  setFriendFrequency: Ok;
  getSharedHours: { noOverlap: string[] };
  registerDevice: Ok;
  unregisterDevice: Ok;
  answerCall: AudioTicket;
  declineCall: Ok;
  markConnected: Ok;
  voteExtend: Ok;
  hangUp: Ok;
  tryFallback: AudioTicket;
  startCallback: AudioTicket;
  blockUser: Ok;
  unblockUser: Ok;
  listBlocked: { people: { uid: string; displayName: string }[] };
  reportUser: Ok;
  deleteAccount: Ok;
}

/** Sent as `details.code` on an error, so the app can react without reading the sentence. */
export type AppErrorCode =
  | 'signedOut' | 'invalid' | 'notAllowed' | 'notFound' | 'slowDown'
  | 'inviteInvalid' | 'inviteOwn' | 'alreadyFriends'
  | 'tooLate' | 'otherDevice' | 'unreachable' | 'nobodyFree' | 'fallbackUsed' | 'busy' | 'unexpected';

/** Emulator only. Each is refused outside it. */
export const devApi = {
  /** Rings me and a friend now. `friendAnswers` makes a demo friend pick up and optionally vote. */
  devRingMe: z.strictObject({
    friendUid: uid.optional(),
    fast: z.boolean().default(true),
    friend: z.enum(['none', 'answers', 'answersAndExtends', 'declines']).default('answers'),
  }),
  devFillHistory: none,
  devShowRecap: none,
  devTick: none,
} as const;
