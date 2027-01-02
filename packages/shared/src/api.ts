import { z } from 'zod';
import type { Feed } from './feed';
import { LIMITS } from './timing';
import { isValidTimeZone, minutesOf } from './time';
import { WEEKDAYS } from './types';
import { isIndecent, isReadable, poses, tidyName } from './decency';
import { usernameSchema } from './username';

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
const PICK_ANOTHER = "That name can't be used here. Pick another one.";
export const displayNameSchema = z
  .string()
  .max(200, 'That name is a little long')
  .transform(tidyName)
  .pipe(
    z
      .string()
      .min(1, 'Add your name')
      .max(40, 'That name is a little long')
      .refine(isReadable, 'Add your name')
      .refine((n) => !isIndecent(n) && !poses(n), PICK_ANOTHER),
  );
/** For choosing one. Looking someone up takes any username, so an old one still works. */
const newUsername = usernameSchema.refine((n) => !isIndecent(n), PICK_ANOTHER.replace('name', 'username'));
/** A small picture stored inline. Never a web address: loading one would tell its owner who is looking, and from where. */
export const photoSchema = z
  .string()
  .max(LIMITS.photoMaxChars)
  .regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/)
  .nullable();
const phone = z.string().regex(/^\+[1-9]\d{6,14}$/, "That doesn't look like a phone number");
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
    username: newUsername.optional(),
    isAdultConfirmed: z.literal(true, 'You need to be 18 or older'),
  }),
  updateProfile: z.strictObject({
    displayName: displayNameSchema.optional(),
    photoURL: photoSchema.optional(),
    timeZone: timeZone.optional(),
    notificationsEnabled: z.boolean().optional(),
    tint: z.number().int().min(0).max(LIMITS.tints - 1).nullable().optional(),
  }),
  /** Is this name free? If not, a few that are. */
  checkUsername: z.strictObject({ username: newUsername }),
  setUsername: z.strictObject({ username: newUsername }),
  setFindable: z.strictObject({ username: z.boolean().optional(), phone: z.boolean().optional() }),
  /** Texts a code to a number, to prove it's mine. */
  startPhone: z.strictObject({ phone }),
  confirmPhone: z.strictObject({ phone, code: z.string().trim().regex(/^\d{4,10}$/, 'The code is only numbers') }),
  removePhone: none,
  /** One exact username. There is no way to browse or to search for part of one. */
  findPerson: z.strictObject({ username: usernameSchema }),
  /** Which of these numbers belong to someone here? They are compared and forgotten. */
  matchContacts: z.strictObject({ phones: z.array(phone).max(LIMITS.contactsMax) }),
  requestFriend: z.union([z.strictObject({ username: usernameSchema }), z.strictObject({ phone })]),
  setRhythm: z.strictObject({ rhythm: z.enum(['daily', 'some', 'weekly']) }),
  updateAvailability: z.strictObject({ availability: availabilitySchema }),
  setPaused: z.strictObject({ pause: z.enum(['off', 'day', 'week', 'indefinite']) }),
  skipToday: z.strictObject({ skip: z.boolean() }),
  createInvite: none,
  /** Works signed out. */
  previewInvite: z.strictObject({ code }),
  redeemInvite: z.strictObject({ code }),
  respondToFriendRequest: z.strictObject({ friendUid: uid, accept: z.boolean() }),
  removeFriend: byFriend,
  setFriendFrequency: z.strictObject({ friendUid: uid, frequency: z.enum(['more', 'normal', 'less', 'never']) }),
  setFriendNote: z.strictObject({ friendUid: uid, note: z.string().trim().max(LIMITS.noteMaxChars, 'That note is a little long') }),
  setInFeed: z.strictObject({ on: z.boolean() }),
  /** Who my friends talked to, from yesterday back. See feed.ts for who sees what. */
  getFeed: none,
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
  /** A conversation starter for both. `after` is the one I was looking at, so two taps at once count as one. */
  nextStarter: z.strictObject({ callId, after: z.number().int().min(0).max(9999).nullable() }),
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
  /** Everything kept about me, for me. */
  exportMyData: none,
  /** Works signed out. A crash, described without saying who it happened to. */
  reportProblem: z.strictObject({
    message: z.string().max(500),
    stack: z.string().max(4000),
    where: z.string().max(100),
    version: z.string().max(40),
    platform: z.enum(['ios', 'android', 'web']),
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
/** What someone sees before asking to be friends. */
export interface FoundPerson {
  displayName: string;
  photoURL: string | null;
  tint: number | null;
  username: string | null;
}
interface Ok {
  ok: true;
}
export interface ApiOutput {
  completeOnboarding: Ok;
  updateProfile: Ok;
  checkUsername: { free: boolean; ideas: string[] };
  setUsername: Ok;
  setFindable: Ok;
  startPhone: Ok;
  confirmPhone: Ok;
  removePhone: Ok;
  findPerson: { person: (FoundPerson & { relation: 'none' | 'me' | 'friends' | 'iAsked' | 'theyAsked' }) | null };
  matchContacts: { people: (FoundPerson & { phone: string })[] };
  requestFriend: { displayName: string; status: 'pending' | 'accepted' };
  setInFeed: Ok;
  getFeed: Feed;
  setRhythm: Ok;
  updateAvailability: Ok;
  setPaused: Ok;
  skipToday: Ok;
  createInvite: { code: string; url: string; expiresAt: number };
  previewInvite: { valid: boolean; displayName: string | null; photoURL: string | null };
  redeemInvite: { friendUid: string; displayName: string; status: 'pending' | 'accepted' };
  respondToFriendRequest: Ok;
  removeFriend: Ok;
  setFriendFrequency: Ok;
  setFriendNote: Ok;
  getSharedHours: { noOverlap: string[] };
  registerDevice: Ok;
  unregisterDevice: Ok;
  answerCall: AudioTicket;
  declineCall: Ok;
  markConnected: Ok;
  voteExtend: Ok;
  nextStarter: Ok;
  hangUp: Ok;
  tryFallback: AudioTicket;
  startCallback: AudioTicket;
  blockUser: Ok;
  unblockUser: Ok;
  listBlocked: { people: { uid: string; displayName: string }[] };
  reportUser: Ok;
  exportMyData: { file: string };
  reportProblem: Ok;
  deleteAccount: Ok;
}

/** Sent as `details.code` on an error, so the app can react without reading the sentence. */
export type AppErrorCode =
  | 'closed' | 'signedOut' | 'invalid' | 'notAllowed' | 'notFound' | 'slowDown'
  | 'usernameTaken' | 'codeWrong'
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
