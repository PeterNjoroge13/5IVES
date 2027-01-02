/**
 * The phone gives every call its own ID, and may hear about one call twice: from a push and from Firestore.
 * This keeps track of which is which. It only does bookkeeping, so it can be tested without a phone.
 */
export type EndReason = 'ended' | 'didntLineUp' | 'otherDevice' | 'failed';

export interface SystemSession {
  id: string;
  origin: 'incoming' | 'outgoingApp' | 'outgoingSystem';
  status: 'requesting' | 'connecting' | 'ringing' | 'connected' | 'ended';
  incomingCallEvent?: { serverCallId: string } | undefined;
}

interface Entry {
  sessionId: string | null;
  outgoing: boolean;
  answered: boolean;
  /** The app already knows the person answered, because they tapped inside it. */
  answeredInApp: boolean;
  /** The system is waiting for us to say the sound is connected. */
  requestId: string | null;
  connected: boolean;
  /** Outgoing only: the system has accepted the call. */
  started: boolean;
  /** Outgoing only: the system already knows the sound is connected. */
  reported: boolean;
  muted: boolean;
  /** Mute changes we asked for. The system repeats each one back to us. */
  muteEchoes: boolean[];
  ended: EndReason | null;
}

export type AddedResult =
  | { action: 'track'; callId: string; answerNow: boolean }
  /** A second copy of a call, or a call that is already over. Take it off the screen. */
  | { action: 'dismiss'; reason: EndReason }
  | { action: 'ignore' };

export type ConnectStep = { kind: 'fulfill'; requestId: string } | { kind: 'reportOutgoing'; sessionId: string } | null;

/** Enough to recognize a late push. Old calls are forgotten after this many newer ones. */
const REMEMBER = 20;
/** As long as a ring, and a little slack for a slow start. */
const REMEMBER_VANISHED_MS = 45_000;

export class CallLedger {
  private calls = new Map<string, Entry>();
  /** Answers that arrived before we knew which call they belong to. */
  private earlyAnswers = new Map<string, string>();

  /** Calls the phone showed and lost before this code was listening, by when they began. Which call it was isn't known. */
  private vanished = new Map<string, number>();

  private entry(callId: string): Entry {
    let entry = this.calls.get(callId);
    if (!entry) {
      entry = {
        sessionId: null, outgoing: false, answered: false, answeredInApp: false, requestId: null,
        connected: false, started: false, reported: false, muted: false, muteEchoes: [], ended: null,
      };
      this.calls.set(callId, entry);
      for (const [id, old] of this.calls) {
        if (this.calls.size <= REMEMBER) break;
        if (old.ended) this.calls.delete(id);
      }
    }
    return entry;
  }

  private bySession(sessionId: string): [string, Entry] | null {
    for (const pair of this.calls) if (pair[1].sessionId === sessionId) return pair;
    return null;
  }

  callIdOf(sessionId: string): string | null {
    return this.bySession(sessionId)?.[0] ?? null;
  }

  sessionIdOf(callId: string): string | null {
    return this.calls.get(callId)?.sessionId ?? null;
  }

  /** True when this call is neither on the system's screen nor over, so it still has to be shown. */
  needsShowing(callId: string): boolean {
    const entry = this.calls.get(callId);
    return !entry || (!entry.sessionId && !entry.ended);
  }

  /** The phone showed a call while the app was still starting, and it's already off the screen. */
  vanishedEarly(sessionId: string, at: number): void {
    if (!this.bySession(sessionId)) this.vanished.set(sessionId, at);
  }

  /**
   * True if this ringing call is the one that vanished: the person already said no on the lock screen, so it must
   * not ring again. There is only ever one call at a time, and a ring is short, so a recent one has to be it.
   */
  wasDismissedEarly(callId: string, now: number): boolean {
    const recent = [...this.vanished].some(([, at]) => Math.abs(now - at) < REMEMBER_VANISHED_MS);
    this.vanished.clear();
    if (!recent || !this.needsShowing(callId)) return false;
    this.entry(callId).ended = 'ended';
    return true;
  }

  /** The system is showing a call, however it got there. */
  added(session: SystemSession): AddedResult {
    const callId = session.incomingCallEvent?.serverCallId;
    if (session.origin !== 'incoming' || !callId || session.status === 'ended') return { action: 'ignore' };
    const entry = this.entry(callId);
    if (entry.ended) return { action: 'dismiss', reason: entry.ended };
    if (entry.sessionId === session.id) return { action: 'track', callId, answerNow: false };
    if (entry.sessionId) return { action: 'dismiss', reason: 'otherDevice' };
    entry.sessionId = session.id;
    return { action: 'track', callId, answerNow: entry.answeredInApp && session.status === 'ringing' };
  }

  /** Returns a reason if the call already ended while the system was still starting it. */
  outgoing(callId: string, sessionId: string): EndReason | null {
    const entry = this.entry(callId);
    entry.sessionId = sessionId;
    entry.outgoing = true;
    entry.answered = true;
    return entry.ended;
  }

  /** The system says the person answered. Returns the call to tell the app about, once. */
  answered(sessionId: string, requestId: string | null): string | null {
    const found = this.bySession(sessionId);
    if (!found) {
      if (requestId) this.earlyAnswers.set(sessionId, requestId);
      return null;
    }
    const [callId, entry] = found;
    const request = requestId ?? this.earlyAnswers.get(sessionId) ?? null;
    this.earlyAnswers.delete(sessionId);
    if (request) entry.requestId = request;
    const isNews = !entry.answered && !entry.answeredInApp;
    entry.answered = true;
    return isNews ? callId : null;
  }

  hasEarlyAnswer(sessionId: string): boolean {
    return this.earlyAnswers.has(sessionId);
  }

  /** Returns the system call to answer, or null if there is none yet or it was already answered. */
  answeredInApp(callId: string): string | null {
    const entry = this.entry(callId);
    entry.answeredInApp = true;
    return entry.answered || entry.ended ? null : entry.sessionId;
  }

  /** The sound is connected. Returns what to tell the system, now or once it is ready to hear it. */
  connected(callId: string): ConnectStep {
    const entry = this.entry(callId);
    entry.connected = true;
    return this.nextConnectStep(entry);
  }

  /** The system accepted our outgoing call. */
  started(sessionId: string): ConnectStep {
    const entry = this.bySession(sessionId)?.[1];
    if (!entry) return null;
    entry.started = true;
    return this.nextConnectStep(entry);
  }

  /** An answer request that came in after the sound was already connected. */
  afterAnswer(callId: string): ConnectStep {
    return this.nextConnectStep(this.entry(callId));
  }

  private nextConnectStep(entry: Entry): ConnectStep {
    if (!entry.connected || entry.ended) return null;
    if (entry.outgoing) {
      if (!entry.started || !entry.sessionId || entry.reported) return null;
      entry.reported = true;
      return { kind: 'reportOutgoing', sessionId: entry.sessionId };
    }
    if (!entry.requestId) return null;
    const requestId = entry.requestId;
    entry.requestId = null;
    return { kind: 'fulfill', requestId };
  }

  /** Our side ended the call. Returns what has to be cleared, or null if nothing is on screen. */
  endedByApp(callId: string, reason: EndReason): { sessionId: string; requestId: string | null } | null {
    const entry = this.entry(callId);
    if (entry.ended) return null;
    entry.ended = reason;
    return entry.sessionId ? { sessionId: entry.sessionId, requestId: entry.requestId } : null;
  }

  /** The person ended it on the system's screen. */
  endedBySystem(sessionId: string): { callId: string; kind: 'decline' | 'hangUp' } | null {
    this.earlyAnswers.delete(sessionId);
    const found = this.bySession(sessionId);
    if (!found || found[1].ended) return null;
    const [callId, entry] = found;
    entry.ended = 'ended';
    return { callId, kind: entry.answered || entry.answeredInApp ? 'hangUp' : 'decline' };
  }

  /** The system gave up by itself, for example when its own ringing time ran out. The server decides the rest. */
  timedOut(sessionId: string): void {
    this.earlyAnswers.delete(sessionId);
    const entry = this.bySession(sessionId)?.[1];
    if (entry && !entry.ended) entry.ended = 'didntLineUp';
  }

  /** Returns the system call to change, or null if it already matches. */
  requestMute(callId: string, muted: boolean): string | null {
    const entry = this.calls.get(callId);
    if (!entry?.sessionId || entry.ended || entry.muted === muted) return null;
    entry.muted = muted;
    entry.muteEchoes.push(muted);
    return entry.sessionId;
  }

  muteFailed(callId: string, muted: boolean): void {
    const entry = this.calls.get(callId);
    const at = entry?.muteEchoes.lastIndexOf(muted) ?? -1;
    if (!entry || at < 0) return;
    entry.muteEchoes.splice(at, 1);
    entry.muted = !muted;
  }

  /** Returns true if the person used the system's mute button, false if this only repeats our own change. */
  muteReported(sessionId: string, muted: boolean): boolean {
    const entry = this.bySession(sessionId)?.[1];
    if (!entry || entry.ended) return false;
    if (entry.muteEchoes[0] === muted) {
      entry.muteEchoes.shift();
      return false;
    }
    entry.muted = muted;
    return true;
  }
}
