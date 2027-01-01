import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import type { AudioTicket, CallKind, CallTiming, DeviceDoc, Millis, Rng } from '@app/shared';

export interface Device extends DeviceDoc {
  uid: string;
  deviceId: string;
}

export interface IncomingCall {
  callId: string;
  /** Different for each person, the same for all of that person's devices. */
  eventId: string;
  kind: CallKind;
  caller: { id: string; displayName: string; photoURL: string | null };
  ringingAt: Millis;
  ringExpiresAt: Millis;
}
export interface StopRinging {
  callId: string;
  eventId: string;
  /** True when another of this person's own devices picked up. */
  answeredElsewhere: boolean;
}
export interface Note {
  title: string;
  body: string;
  /** A path inside the app, such as /friend/abc. */
  link: string;
}

/** Devices whose token the push service says is gone for good. */
export interface PushResult {
  goneDevices: string[];
  /** Only the token for ordinary notes is gone. The device can still ring. */
  goneAlertTokens: string[];
}

export interface PushSender {
  incomingCall(devices: Device[], payload: IncomingCall): Promise<PushResult>;
  stopRinging(devices: Device[], payload: StopRinging): Promise<PushResult>;
  note(devices: Device[], note: Note): Promise<PushResult>;
}

export interface RoomService {
  kind: 'local' | 'livekit';
  /** A short-lived pass into the room for one person. */
  ticket(roomName: string, uid: string): Promise<Omit<AudioTicket, 'callId'>>;
  close(roomName: string): Promise<void>;
  /** Is this person in the room through a connection other than the one that just ended? */
  isStillThere(roomName: string, uid: string, endedConnection: string): Promise<boolean>;
}

/** Proves that a phone number is someone's own, and turns numbers into IDs that can't be read back. */
export interface PhoneService {
  id(phone: string): string;
  /** False when this number can't get texts. */
  sendCode(phone: string): Promise<boolean>;
  checkCode(phone: string, code: string): Promise<boolean>;
  /** For everyone together, because each text costs money. */
  textsPerDay: number;
}

export interface TaskQueue {
  wakeAt(callId: string, at: Millis): Promise<void>;
}

export interface Ctx {
  db: Firestore;
  auth: Auth;
  now(): Millis;
  rng: Rng;
  push: PushSender;
  rooms: RoomService;
  tasks: TaskQueue;
  /** Null until texts are set up. Everything else works without. */
  phones: PhoneService | null;
  /** Timing for new calls. Each local call remembers the one it started with. */
  timing(): Promise<CallTiming>;
  /** True only in the emulator. */
  isLocal: boolean;
  /** Where invite links point. */
  webOrigin: string;
  /** Emulator only: lets demo friends pick up a new call. */
  onLocalCall?(callId: string): void;
}
