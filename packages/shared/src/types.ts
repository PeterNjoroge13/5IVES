/** All instants are milliseconds since the epoch, in Firestore too, so shared logic never sees SDK types. */
export type Millis = number;

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Local wall-clock times, "HH:mm". `end` may be "24:00". If end <= start the window crosses midnight. */
export interface TimeWindow {
  start: string;
  end: string;
}
/** A window belongs to the weekday on which it starts. */
export type Availability = Record<Weekday, TimeWindow[]>;

/** How often a person wants their automatic five. Only they can see it. */
export type Rhythm = 'daily' | 'some' | 'weekly';

export type Frequency = 'more' | 'normal' | 'less' | 'never';

/** users/{uid}: readable by the owner only. */
export interface UserDoc {
  displayName: string;
  photoURL: string | null;
  timeZone: string;
  createdAt: Millis;
  availability: Availability;
  ringsPaused: boolean;
  /** null while paused means "until I turn it back on". */
  pausedUntil: Millis | null;
  /** Local date "yyyy-MM-dd" the person chose to skip. */
  skipDate: string | null;
  onboardingComplete: boolean;
  isAdultConfirmed: boolean;
  /** Kept in step with the devices subcollection, so the planner needs one read per person. */
  hasDevice: boolean;
  /** Seeded demo person: eligible without a device. Only ever set in the emulator. */
  demo?: boolean;
  /** Quiet notifications such as "Want to call back?". Incoming calls are not affected. */
  notificationsEnabled: boolean;
  plan: 'free';
  /** Missing means "daily". */
  rhythm?: Rhythm;
  /** Which avatar color they picked, from 0. Missing means one is chosen from their ID. */
  tint?: number | null;
  /** Without the @. */
  username?: string;
  /** A checked phone number, as its last two digits. The whole number is never stored. */
  phone?: { end: string; country: string };
  /** Who can find me. Missing means yes. */
  findByUsername?: boolean;
  findByPhone?: boolean;
  /** In the friends feed. Missing means yes. Out means out both ways: not shown, and not shown to. */
  inFeed?: boolean;
  /** Conversation starters that came up in my calls, by position in STARTERS. */
  startersSeen?: number[];
}

/** publicProfiles/{uid}: readable by the owner, friends and people with a pending request. */
export interface PublicProfile {
  displayName: string;
  photoURL: string | null;
  tint?: number | null;
  username?: string;
}

export type PushKind = 'apnsVoip' | 'fcm' | 'local';
/** users/{uid}/devices/{deviceId}: server only. */
export interface DeviceDoc {
  platform: 'ios' | 'android' | 'web';
  pushToken: string;
  pushKind: PushKind;
  /** Token for ordinary notifications. On iPhone it differs from the VoIP token. */
  alertToken: string | null;
  updatedAt: Millis;
}

/** friendships/{uidA_uidB}, IDs sorted: readable by both members. */
export interface FriendshipDoc {
  members: [string, string];
  status: 'pending' | 'accepted';
  requestedBy: string;
  createdAt: Millis;
  lastTalkedAt: Millis | null;
  totalCalls: number;
  totalSeconds: number;
  weekStreak: number;
  /** ISO week, "2026-W53". */
  lastStreakWeek: string | null;
}

/** pairStats/{pairId}: server only. */
export interface PairStatsDoc {
  members: [string, string];
  /** Attempts in a row that did not connect. */
  missStreak: number;
  lastAttemptAt: Millis | null;
}

/** friendPrefs/{uid}/friends/{friendUid}: readable by the owner only. */
export interface FriendPrefDoc {
  /** Missing means "normal". */
  frequency?: Frequency;
  /** Something to bring up next time. Only the person who wrote it can see it. */
  note?: string;
}

/** usernames/{name}: server only. One document per name keeps names unique. */
export interface UsernameDoc {
  uid: string;
  /** Set once the person has moved to another name. */
  releasedAt: Millis | null;
}

/** phones/{scrambled number}: server only. The number can't be read back from the ID. */
export interface PhoneDoc {
  uid: string;
  checkedAt: Millis;
}

/** declines/{by_from}: server only. */
export interface DeclineDoc {
  uids: [by: string, from: string];
  at: Millis;
}

/** invites/{code}: server only. */
export interface InviteDoc {
  createdBy: string;
  createdAt: Millis;
  expiresAt: Millis;
  useCount: number;
  maxUses: number;
}

/** scheduledRings/{ringId}: server only. */
export interface ScheduledRingDoc {
  members: [string, string];
  /** Each member's own local date, same order as members. */
  localDates: [string, string];
  scheduledFor: Millis;
  status: 'planned' | 'rung' | 'cancelled';
  createdAt: Millis;
}

/** dailySlots/{uid_localDate}: server only. Its existence means the day is taken. */
export interface DailySlotDoc {
  uid: string;
  localDate: string;
  ringId: string;
  scheduledFor: Millis;
  status: 'planned' | 'rung';
  /** True once this person used "Try someone else" that day. */
  fallbackUsed: boolean;
}

export type CallKind = 'daily' | 'fallback' | 'callback';
export type CallStatus = 'ringing' | 'connecting' | 'active' | 'missed' | 'failed' | 'ended';
export type CallOutcome = 'talked' | 'didntLineUp';

/** calls/{callId}: readable by the two members. Nothing here may hint at one person's choice. */
export interface CallDoc {
  members: [string, string];
  kind: CallKind;
  status: CallStatus;
  /** Set for fallback and callback only: the person who started it. */
  startedBy: string | null;
  ringingAt: Millis;
  ringExpiresAt: Millis;
  connectDeadline: Millis | null;
  connectedAt: Millis | null;
  /** When to show "Keep talking?". Null once extended. */
  promptAt: Millis | null;
  endsAt: Millis | null;
  /** When to show the friendly one-minute warning on an extended call. */
  warnAt: Millis | null;
  endedAt: Millis | null;
  extended: boolean;
  roomName: string;
  durationSeconds: number;
  /** Counts toward streaks and recaps. */
  counted: boolean;
  outcome: CallOutcome | null;
  /** Whole days since these two last talked, measured when the call ends. Null for a first call. */
  gapDays: number | null;
  /** The conversation starter on both screens, by position in STARTERS. It never says who asked for it. */
  starter?: number;
  /** The pair's streak after this call, for the after-call screen. */
  streakAfter: number | null;
}

/** calls/{callId}/private/{uid}: server only. */
export interface CallPrivateDoc {
  answeredAt: Millis | null;
  answeredDevice: string | null;
  declinedAt: Millis | null;
  connectedAt: Millis | null;
  leftAt: Millis | null;
  votedAt: Millis | null;
}

/**
 * users/{uid}/state/call: readable by the owner only. How a person's devices find their call and
 * how their other devices stop ringing, without the friend being able to notice.
 * Deleted when the call is over.
 */
export interface MyCallState {
  callId: string;
  phase: 'ringing' | 'answered' | 'dismissed';
  deviceId: string | null;
  updatedAt: Millis;
}

export interface RecapPerson {
  uid: string;
  displayName: string;
  calls: number;
  seconds: number;
}
/** recaps/{uid_yyyyMM}: readable by the owner only. */
export interface RecapDoc {
  uid: string;
  /** "2026-12" */
  month: string;
  createdAt: Millis;
  totalCalls: number;
  totalSeconds: number;
  /** Most calls first. */
  people: RecapPerson[];
  peopleUids: string[];
  mostCalled: string;
  /** The longest silence a call ended. Null if there were only first calls. */
  longestGap: { uid: string; displayName: string; days: number } | null;
}

/** config/app: readable by anyone. Lets an app that is too old to work say so. */
export interface AppConfigDoc {
  minVersion?: { ios?: string; android?: string; web?: string };
}

/** Stands in for a deleted person in old calls and other people's recaps. */
export const DELETED_UID = 'deleted-user';
export const DELETED_NAME = 'A past friend';

export const pairId = (a: string, b: string): string => (a < b ? `${a}_${b}` : `${b}_${a}`);
export const sortPair = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);
export const otherMember = (members: readonly [string, string], uid: string): string =>
  members[0] === uid ? members[1] : members[0];
export const slotId = (uid: string, localDate: string): string => `${uid}_${localDate}`;
export const recapId = (uid: string, month: string): string => `${uid}_${month.replace('-', '')}`;
