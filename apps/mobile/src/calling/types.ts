import type { AudioTicket, PushKind } from '@app/shared';

/** The parts of calling that differ between a browser and a real phone. Screens only see these. */

export interface CallPerson {
  callId: string;
  friendUid: string;
  friendName: string;
  photoURL: string | null;
}

export interface DeviceTokens {
  pushKind: PushKind;
  pushToken: string;
  alertToken: string | null;
}

export interface NativeCallHandlers {
  /** The person answered from the lock screen or system call screen. */
  onAnswer(callId: string): void;
  onDecline(callId: string): void;
  onHangUp(callId: string): void;
  onMuteChanged(muted: boolean): void;
}

/** Who draws the ringing screen and owns the system call. */
export interface NativeCallUI {
  /** True when the phone's own call screen shows incoming calls, so the app must not draw one too. */
  readonly systemScreen: boolean;
  start(handlers: NativeCallHandlers): () => void;
  /** Calls back now and whenever the tokens change. */
  registerPush(onTokens: (tokens: DeviceTokens) => void): () => void;
  /** Safe to call for a call that a push already reported. */
  showIncoming(person: CallPerson): Promise<void>;
  /** For "Try someone else" and "Call now". */
  showOutgoing(person: CallPerson): Promise<void>;
  /** The person tapped Answer inside the app. */
  answeredInApp(callId: string): Promise<void>;
  /**
   * Call as soon as this phone's own sound is connected (MediaHandlers.onConnected), without waiting for the friend.
   * iPhone turns the microphone on only after this.
   */
  connected(callId: string): Promise<void>;
  /** Clears any system call screen. Safe to call twice. */
  ended(callId: string, reason: 'ended' | 'didntLineUp' | 'otherDevice' | 'failed'): Promise<void>;
  setMuted(callId: string, muted: boolean): Promise<void>;
}

export type LinkQuality = 'good' | 'weak' | 'reconnecting';

export interface MediaHandlers {
  /** My own audio is connected. The server decides when both are. */
  onConnected(): void;
  onQuality(quality: LinkQuality): void;
  /** Gone for good, after the media library gave up reconnecting. */
  onDisconnected(): void;
}

/** The phone's settings don't let this app use the microphone. Trying again can't fix it, only the person can. */
export class MicrophoneOff extends Error {}

/** Carries the sound. One call at a time. */
export interface CallMedia {
  connect(ticket: AudioTicket, handlers: MediaHandlers): Promise<void>;
  disconnect(): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setSpeaker(on: boolean): Promise<void>;
}
