import {
  isOver,
  otherMember,
  type AppErrorCode,
  type AudioTicket,
  type CallDoc,
  type Millis,
  type MyCallState,
} from '@app/shared';
import type { ServerClock } from '../lib/clock';
import { MicrophoneOff, type CallMedia, type CallPerson, type LinkQuality, type NativeCallUI } from './types';

/**
 * One person's side of one call. It knows nothing about React or Firebase, so it can be tested with
 * fakes. The server owns the call: this follows `users/{uid}/state/call` and `calls/{id}`, and
 * never ends a call because of a timer of its own.
 */
export type SessionPhase =
  | 'idle'
  /** My phone is ringing. */
  | 'incoming'
  /** I pressed "Call now" or "Try someone else". */
  | 'outgoing'
  /** I answered. Nothing is said about whether the friend has. */
  | 'getting'
  | 'connecting'
  | 'active'
  /** I hung up and the server is closing the call. */
  | 'ending'
  | 'over';

export interface SessionView {
  phase: SessionPhase;
  callId: string | null;
  friendUid: string | null;
  call: CallDoc | null;
  muted: boolean;
  speaker: boolean;
  quality: LinkQuality;
  /** I said yes to "Keep talking?". */
  voted: boolean;
  /** Offer "Try someone else" on the screen after a miss. */
  canTryElse: boolean;
  tryingElse: boolean;
  error: string | null;
}

export interface SessionApi {
  answerCall(i: { callId: string; deviceId: string }): Promise<AudioTicket>;
  declineCall(i: { callId: string }): Promise<unknown>;
  markConnected(i: { callId: string }): Promise<unknown>;
  voteExtend(i: { callId: string }): Promise<unknown>;
  hangUp(i: { callId: string }): Promise<unknown>;
  tryFallback(i: { callId: string; deviceId: string }): Promise<AudioTicket>;
  startCallback(i: { friendUid: string; deviceId: string }): Promise<AudioTicket>;
}

export interface SessionDeps {
  uid: string;
  deviceId: string;
  api: SessionApi;
  /** Calls back with the document now and on every change. Returns a stop function. */
  watchCall(callId: string, onCall: (call: CallDoc | null) => void): () => void;
  person(friendUid: string): { name: string; photoURL: string | null };
  media: CallMedia;
  ui: NativeCallUI;
  clock: ServerClock;
  localNow?: () => Millis;
  wait?: (ms: number) => Promise<void>;
  /** Turns any error into a sentence and a code. */
  explain(error: unknown): { message: string; code: AppErrorCode };
}

const IDLE: SessionView = {
  phase: 'idle',
  callId: null,
  friendUid: null,
  call: null,
  muted: false,
  speaker: false,
  quality: 'good',
  voted: false,
  canTryElse: false,
  tryingElse: false,
  error: null,
};
const RETRY_MS = [500, 1500, 3000];
const REJOIN_MS = [1000, 3000, 6000];
/** Shown to the person whose phone it is, never to the friend. */
export const MICROPHONE_OFF = "Your microphone is off for this app, so your friend can't hear you. You can turn it on in your phone's settings.";
/** If the server never confirms a hang up, stop showing the call anyway. */
const ENDING_MS = 8000;

export class CallSession {
  private v: SessionView = IDLE;
  private readonly listeners = new Set<() => void>();
  private stopWatch: (() => void) | null = null;
  private stopUI: (() => void) | null = null;
  /** Grows whenever the current call changes, so late replies about an older one are dropped. */
  private gen = 0;
  /** Calls I'm finished with. The server may still mention them for a moment. */
  private readonly done = new Set<string>();
  /** Calls I asked the server to start and haven't heard back about. They have no ID yet. */
  private startsInFlight = 0;
  private lastState: MyCallState | null = null;
  /** Answered on the lock screen before the app had loaded the call. */
  private answeredEarly: string | null = null;
  private answered = false;
  private announced = false;
  private rejoins = 0;
  private askedAt: { answer?: Millis; connected?: Millis } = {};
  private readonly localNow: () => Millis;
  private readonly wait: (ms: number) => Promise<void>;

  constructor(private readonly d: SessionDeps) {
    this.localNow = d.localNow ?? Date.now;
    this.wait = d.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getView = (): SessionView => this.v;

  start(): void {
    this.stopUI = this.d.ui.start({
      onAnswer: (id) => {
        if (id === this.v.callId && this.v.phase === 'incoming') void this.answer(true);
        else if (!this.done.has(id)) this.answeredEarly = id;
      },
      onDecline: (id) => {
        if (id === this.v.callId && this.v.phase === 'incoming') return this.decline();
        this.leaveUnseen(id, () => this.d.api.declineCall({ callId: id }));
      },
      onHangUp: (id) => {
        if (id === this.v.callId && this.v.phase !== 'idle') return this.hangUp();
        this.leaveUnseen(id, () => this.d.api.hangUp({ callId: id }));
      },
      onMuteChanged: (muted) => this.applyMute(muted),
    });
  }
  /** Signing out or closing the app. Doesn't hang up: the server notices the lost audio. */
  stop(): void {
    this.stopUI?.();
    this.stopUI = null;
    this.reset();
  }

  /** The person acted on the system screen before the app had loaded the call. */
  private leaveUnseen(callId: string, tell: () => Promise<unknown>): void {
    if (this.done.has(callId)) return;
    if (callId === this.v.callId) this.finishQuietly();
    this.done.add(callId);
    void this.retry(tell);
  }

  // What the server says

  onState(state: MyCallState | null): void {
    this.lastState = state;
    this.d.clock.received(state?.updatedAt);
    // My own new call may show up here before its function replies. That reply has the audio ticket.
    if (this.startsInFlight > 0 || !state || this.done.has(state.callId)) return;
    const current = state.callId === this.v.callId;
    if (state.phase === 'ringing') {
      if (!current) this.begin(state.callId, false);
      return;
    }
    if (state.phase === 'answered' && state.deviceId === this.d.deviceId) {
      if (current) {
        if (this.askedAt.answer) this.d.clock.writtenAfter(state.updatedAt, this.askedAt.answer);
        return;
      }
      // The app was reloaded in the middle of a call.
      this.begin(state.callId, true);
      void this.rejoin(0);
      return;
    }
    // Answered on another device, or dismissed there.
    if (current) {
      void this.d.ui.ended(state.callId, 'otherDevice');
      this.finishQuietly();
    }
  }

  private onCall = (call: CallDoc | null): void => {
    if (!call) return;
    this.d.clock.received(Math.max(call.ringingAt, call.connectedAt ?? 0, call.endedAt ?? 0));
    if (this.askedAt.connected) this.d.clock.writtenAfter(call.connectedAt, this.askedAt.connected);
    const friendUid = otherMember(call.members, this.d.uid);
    this.set({ call, friendUid });
    if (isOver(call)) return this.finish(call);
    if (this.v.phase === 'ending') return;

    if (call.status === 'ringing') {
      if (!this.answered) {
        this.set({ phase: 'incoming' });
        this.announce('showIncoming');
        if (this.answeredEarly === this.v.callId) void this.answer(true);
      } else {
        const mine = call.startedBy === this.d.uid;
        this.set({ phase: mine ? 'outgoing' : 'getting' });
        if (mine) this.announce('showOutgoing');
      }
    } else if (this.answered) this.set({ phase: call.status === 'active' ? 'active' : 'connecting' });
  };

  private finish(call: CallDoc): void {
    const { phase } = this.v;
    if (phase === 'over') return;
    const callId = this.v.callId as string;
    this.done.add(callId);
    void this.d.media.disconnect();
    void this.d.ui.ended(callId, call.outcome === 'talked' ? 'ended' : 'didntLineUp');
    // Opened the app just after it ended: Home says what happened.
    if (phase === 'idle') return this.reset();
    this.gen++;
    this.set({
      phase: 'over',
      quality: 'good',
      error: this.v.error === MICROPHONE_OFF ? MICROPHONE_OFF : null,
      canTryElse: call.outcome === 'didntLineUp' && call.kind === 'daily' && this.answered,
    });
  }

  // What the person does

  async answer(fromSystem = false): Promise<void> {
    const { callId, phase } = this.v;
    if (!callId || phase !== 'incoming' || this.answered) return;
    const gen = this.gen;
    this.answered = true;
    this.set({ phase: 'getting', error: null });
    if (!fromSystem) void this.d.ui.answeredInApp(callId);
    this.askedAt.answer = this.localNow();
    try {
      const ticket = await this.d.api.answerCall({ callId, deviceId: this.d.deviceId });
      if (gen === this.gen) await this.join(ticket);
    } catch (e) {
      if (gen !== this.gen) return;
      const { message, code } = this.d.explain(e);
      if (code === 'otherDevice') {
        void this.d.ui.ended(callId, 'otherDevice');
        return this.finishQuietly();
      }
      if (code === 'tooLate') {
        // Answered in the last instant. The final document is on its way, or already here.
        this.answered = false;
        this.done.add(callId);
        void this.d.ui.ended(callId, 'didntLineUp');
        return this.set({ phase: 'over', canTryElse: false });
      }
      this.answered = false;
      this.set({ phase: 'incoming', error: message });
    }
  }

  decline(): void {
    const { callId, phase } = this.v;
    if (!callId || phase !== 'incoming') return;
    void this.d.ui.ended(callId, 'ended');
    this.finishQuietly();
    void this.retry(() => this.d.api.declineCall({ callId }));
  }

  hangUp(): void {
    const { callId, phase } = this.v;
    if (phase === 'incoming') return this.decline();
    if (phase === 'idle' || phase === 'over' || phase === 'ending') return;
    void this.d.media.disconnect();
    if (!callId) {
      // Still asking the server to start the call. startCall() hangs up as soon as it has an ID.
      return this.reset();
    }
    void this.d.ui.ended(callId, 'ended');
    if (phase !== 'active') {
      this.finishQuietly();
      void this.retry(() => this.d.api.hangUp({ callId }));
      return;
    }
    const gen = ++this.gen;
    this.set({ phase: 'ending' });
    void this.retry(() => this.d.api.hangUp({ callId }));
    void this.wait(ENDING_MS).then(() => gen === this.gen && this.v.phase === 'ending' && this.finishQuietly());
  }

  async keepTalking(): Promise<void> {
    const { callId, phase, voted } = this.v;
    if (!callId || phase !== 'active' || voted) return;
    const gen = this.gen;
    this.set({ voted: true, error: null });
    try {
      await this.d.api.voteExtend({ callId });
    } catch (e) {
      if (gen === this.gen) this.set({ voted: false, error: this.d.explain(e).message });
    }
  }

  setMuted(muted: boolean): void {
    this.applyMute(muted);
    if (this.v.callId) void this.d.ui.setMuted(this.v.callId, muted);
  }
  private applyMute(muted: boolean): void {
    if (muted === this.v.muted) return;
    this.set({ muted });
    void this.d.media.setMuted(muted);
  }
  setSpeaker(on: boolean): void {
    this.set({ speaker: on });
    void this.d.media.setSpeaker(on);
  }

  /** Leaves the after-call screen. */
  dismiss(): void {
    if (this.v.phase === 'over' && !this.v.tryingElse) this.finishQuietly();
  }

  async tryElse(): Promise<void> {
    const { callId, phase, tryingElse } = this.v;
    if (!callId || phase !== 'over' || tryingElse) return;
    this.set({ tryingElse: true, error: null });
    const result = await this.startCall(() => this.d.api.tryFallback({ callId, deviceId: this.d.deviceId }), null);
    if (!result) return;
    const final = result.code === 'nobodyFree' || result.code === 'fallbackUsed' || result.code === 'tooLate';
    this.set({ tryingElse: false, error: result.message, canTryElse: !final });
    this.onState(this.lastState);
  }

  /** "Call now" on a friend. Resolves with a sentence if the call can't start. */
  async callFriend(friendUid: string): Promise<string | null> {
    if (this.v.phase !== 'idle' || this.startsInFlight > 0) return null;
    this.set({ phase: 'outgoing', friendUid });
    const result = await this.startCall(
      () => this.d.api.startCallback({ friendUid, deviceId: this.d.deviceId }),
      friendUid,
    );
    if (!result) return null;
    this.reset();
    // A real ring may have come in while we were asking.
    this.onState(this.lastState);
    return result.message;
  }

  private async startCall(
    ask: () => Promise<AudioTicket>,
    friendUid: string | null,
  ): Promise<{ message: string; code: AppErrorCode } | null> {
    const gen = ++this.gen;
    this.startsInFlight++;
    try {
      const ticket = await ask();
      this.startsInFlight--;
      if (gen !== this.gen) {
        // Cancelled while the server was starting it.
        this.done.add(ticket.callId);
        void this.retry(() => this.d.api.hangUp({ callId: ticket.callId }));
        this.onState(this.lastState);
        return null;
      }
      this.begin(ticket.callId, true, { phase: 'outgoing', friendUid });
      void this.join(ticket);
      return null;
    } catch (e) {
      this.startsInFlight--;
      return gen === this.gen ? this.d.explain(e) : null;
    }
  }

  // Plumbing

  private begin(callId: string, answered: boolean, view: Partial<SessionView> = {}): void {
    const early = this.answeredEarly;
    this.reset(false);
    this.answeredEarly = early;
    this.answered = answered;
    this.set({ ...view, callId });
    // Subscribing may call back at once, so `callId` has to be in place first.
    const stop = this.d.watchCall(callId, (call) => {
      if (this.v.callId === callId) this.onCall(call);
    });
    if (this.v.callId === callId) this.stopWatch = stop;
    else stop();
  }

  private async join(ticket: AudioTicket): Promise<void> {
    const gen = this.gen;
    const current = () => gen === this.gen;
    try {
      await this.d.media.connect(ticket, {
        onConnected: () => {
          if (!current()) return;
          this.rejoins = 0;
          this.set({ quality: 'good', error: null });
          this.askedAt.connected ??= this.localNow();
          void this.d.ui.connected(ticket.callId);
          void this.retry(() => this.d.api.markConnected({ callId: ticket.callId }), current);
        },
        onQuality: (quality) => current() && this.set({ quality }),
        onDisconnected: () => current() && void this.rejoin(this.rejoins++),
      });
      if (!current()) return;
      if (this.v.muted) void this.d.media.setMuted(true);
    } catch (e) {
      if (!current()) return;
      // Keeps trying, in case they turn it on while the call waits.
      if (e instanceof MicrophoneOff) this.set({ error: MICROPHONE_OFF });
      void this.rejoin(this.rejoins++);
    }
  }

  /** Asks for a fresh ticket and joins again. The server ends the call if this never works. */
  private async rejoin(attempt: number): Promise<void> {
    const { callId } = this.v;
    const gen = this.gen;
    if (!callId) return;
    this.set({ quality: 'reconnecting' });
    if (attempt > 0 || this.v.call) await this.wait(REJOIN_MS[Math.min(attempt, REJOIN_MS.length - 1)] as number);
    if (gen !== this.gen) return;
    try {
      const ticket = await this.d.api.answerCall({ callId, deviceId: this.d.deviceId });
      if (gen === this.gen) await this.join(ticket);
    } catch (e) {
      if (gen !== this.gen) return;
      const { code } = this.d.explain(e);
      if (code === 'otherDevice') return this.finishQuietly();
      if (code !== 'tooLate') void this.rejoin(++this.rejoins);
    }
  }

  private announce(kind: 'showIncoming' | 'showOutgoing'): void {
    const { callId, friendUid } = this.v;
    if (this.announced || !callId || !friendUid) return;
    this.announced = true;
    const who = this.d.person(friendUid);
    const person: CallPerson = { callId, friendUid, friendName: who.name, photoURL: who.photoURL };
    void this.d.ui[kind](person).catch(() => undefined);
  }

  private async retry(task: () => Promise<unknown>, wanted: () => boolean = () => true): Promise<void> {
    for (const ms of [...RETRY_MS, null]) {
      if (!wanted()) return;
      try {
        await task();
        return;
      } catch (e) {
        // Only trouble reaching the server is worth another try.
        if (ms === null || this.d.explain(e).code !== 'unexpected') return;
        await this.wait(ms);
      }
    }
  }

  private finishQuietly(): void {
    if (this.v.callId) this.done.add(this.v.callId);
    void this.d.media.disconnect();
    this.reset();
  }

  private reset(notify = true): void {
    this.gen++;
    this.stopWatch?.();
    this.stopWatch = null;
    this.answered = false;
    this.answeredEarly = null;
    this.announced = false;
    this.rejoins = 0;
    this.askedAt = {};
    this.v = IDLE;
    if (notify) this.emit();
  }
  private set(patch: Partial<SessionView>): void {
    const changed = (Object.keys(patch) as (keyof SessionView)[]).some((k) => this.v[k] !== patch[k]);
    if (!changed) return;
    this.v = { ...this.v, ...patch };
    this.emit();
  }
  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
