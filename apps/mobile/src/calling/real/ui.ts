import * as Crypto from 'expo-crypto';
import * as Calls from 'expo-callkit-telecom';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { CallPerson, NativeCallHandlers, NativeCallUI } from '../types';
import { CallLedger, type ConnectStep, type EndReason } from './call-ledger';

/** The phone's own call screen: CallKit on iPhone, Core-Telecom on Android. Written but needs a real phone. */

/**
 * The app often hears about a call from Firestore just before the push arrives. The push can't be stopped, so
 * give it a moment to show the call first. Otherwise the phone could show the same call twice.
 */
const PUSH_GRACE_MS = 2500;

/** Five minutes with a friend: no hold button, no keypad. The server sends the same two values in its push. */
const callOptions = { hasVideo: false, supportsHolding: false, supportsDTMF: false };

const systemReason: Record<EndReason, Calls.CallEndedReason> = {
  ended: 'remoteEnded',
  didntLineUp: 'unanswered',
  otherDevice: 'answeredElsewhere',
  failed: 'failed',
};

const ledger = new CallLedger();
let handlers: NativeCallHandlers | null = null;

/** The server owns the call, so trouble with the system's screen is worth a note but must never stop a call. */
const complain = (error: unknown) => console.warn('System call screen:', error instanceof Error ? error.message : 'failed');
const quietly = (work: Promise<unknown>) => {
  work.catch(complain);
};

async function tellConnected(step: ConnectStep): Promise<void> {
  if (step?.kind === 'fulfill') await Calls.fulfillIncomingCallConnected(step.requestId);
  if (step?.kind === 'reportOutgoing') await Calls.reportOutgoingCallConnected(step.sessionId);
}

function heardAnswer(sessionId: string, requestId: string | null): void {
  const news = ledger.answered(sessionId, requestId);
  if (news) handlers?.onAnswer(news);
  const callId = ledger.callIdOf(sessionId);
  if (callId) quietly(tellConnected(ledger.afterAnswer(callId)));
}

/** Takes in a call the system is showing, whether a push, the app or an earlier run of the app put it there. */
function adopt(session: Calls.CallSession): void {
  const result = ledger.added(session);
  if (result.action === 'dismiss') quietly(Calls.reportCallEnded(session.id, systemReason[result.reason]));
  if (result.action !== 'track') return;
  if (result.answerNow) quietly(Calls.answerCall(session.id));
  // Already answered from the lock screen, before this code was running.
  if (ledger.hasEarlyAnswer(session.id) || session.status === 'connecting') heardAnswer(session.id, null);
}

async function adoptCurrent(): Promise<void> {
  const session = await Calls.getActiveCallSession();
  if (session) adopt(session);
}

/**
 * A "no" on the lock screen while the app was still starting reaches nobody: the library drops that event. All that
 * is left is that a call was reported, and that it's gone. Without this the phone would ring for it a second time.
 */
async function noticeVanished(sessionId: string, at: string): Promise<void> {
  const session = await Calls.getActiveCallSession();
  if (session?.id !== sessionId) ledger.vanishedEarly(sessionId, Date.parse(at));
}

async function show(person: CallPerson): Promise<void> {
  await adoptCurrent();
  if (ledger.wasDismissedEarly(person.callId, Date.now())) return handlers?.onDecline(person.callId);
  if (!ledger.needsShowing(person.callId)) return;
  await Calls.reportIncomingCall({
    ...callOptions,
    eventId: Crypto.randomUUID(),
    serverCallId: person.callId,
    startedAt: new Date().toISOString(),
    caller: {
      id: person.friendUid,
      displayName: person.friendName,
      // Small photos are stored inline, which the system can't load.
      ...(person.photoURL?.startsWith('https://') && { avatarUrl: person.photoURL }),
    },
  });
  await adoptCurrent();
}

export const realCallUI: NativeCallUI = {
  systemScreen: true,

  /**
   * Call this as early as possible. `onAnswer` can fire right away, even before sign-in is restored, when the
   * person answered from the lock screen while the app was closed.
   */
  start(next) {
    handlers = next;
    const subscriptions = [
      Calls.addCallSessionAddedListener(({ session }) => adopt(session)),
      Calls.addIncomingCallReportedListener(({ id, meta }) => {
        if (meta.flushed) quietly(noticeVanished(id, meta.timestamp));
      }),
      Calls.addCallAnsweredListener(({ id, requestId }) => {
        heardAnswer(id, requestId);
        if (!ledger.callIdOf(id)) quietly(adoptCurrent());
      }),
      Calls.addOutgoingCallStartedListener(({ id }) => quietly(tellConnected(ledger.started(id)))),
      Calls.addCallEndedListener(({ id }) => {
        const ended = ledger.endedBySystem(id);
        if (ended?.kind === 'decline') handlers?.onDecline(ended.callId);
        if (ended?.kind === 'hangUp') handlers?.onHangUp(ended.callId);
      }),
      Calls.addReportedCallEndedListener(({ id }) => ledger.timedOut(id)),
      Calls.addSetMutedActionListener(({ id, isMuted }) => {
        if (ledger.muteReported(id, isMuted)) handlers?.onMuteChanged(isMuted);
      }),
    ];
    quietly(adoptCurrent());
    return () => {
      subscriptions.forEach((s) => s.remove());
      if (handlers === next) handlers = null;
    };
  },

  registerPush(onTokens) {
    let stopped = false;
    let alertToken: string | null = null;
    const send = () => {
      const call = Calls.getVoIPPushToken();
      if (stopped || !call) return;
      // Android uses one token for calls and ordinary notifications. iPhone has a separate one for each.
      if (call.type === 'FCM') onTokens({ pushKind: 'fcm', pushToken: call.token, alertToken: call.token });
      else onTokens({ pushKind: 'apnsVoip', pushToken: call.token, alertToken });
    };
    const subscriptions = [Calls.addVoIPPushTokenUpdatedListener(send)];
    Calls.registerVoIPPush();
    if (Platform.OS === 'ios') {
      const heardAlertToken = (data: unknown) => {
        if (typeof data !== 'string' || data === alertToken) return;
        alertToken = data;
        send();
      };
      subscriptions.push(Notifications.addPushTokenListener((token) => heardAlertToken(token.data)));
      quietly(Notifications.getDevicePushTokenAsync().then((token) => heardAlertToken(token.data)));
    }
    send();
    return () => {
      stopped = true;
      subscriptions.forEach((s) => s.remove());
    };
  },

  async showIncoming(person) {
    await adoptCurrent();
    if (!ledger.needsShowing(person.callId)) return;
    // Without a token no push can come, so there's nothing to wait for.
    if (Calls.getVoIPPushToken()) await new Promise((resolve) => setTimeout(resolve, PUSH_GRACE_MS));
    await show(person);
  },

  async showOutgoing(person) {
    const sessionId = await Calls.startOutgoingCall({ id: person.friendUid, displayName: person.friendName }, callOptions);
    const endedMeanwhile = ledger.outgoing(person.callId, sessionId);
    if (endedMeanwhile) return Calls.reportCallEnded(sessionId, systemReason[endedMeanwhile]);
    // The "started" event may have come before we knew the ID.
    const session = await Calls.getActiveCallSession();
    if (session?.id === sessionId && session.status === 'connecting') await tellConnected(ledger.started(sessionId));
  },

  async answeredInApp(callId) {
    await adoptCurrent();
    // If the push hasn't arrived yet, `adopt` answers as soon as the call appears.
    const sessionId = ledger.answeredInApp(callId);
    if (sessionId) await Calls.answerCall(sessionId);
  },

  /**
   * Call this when this phone's own sound is connected, without waiting for the friend. On iPhone the system
   * turns the microphone on only after this, and may put a waiting app to sleep before it.
   */
  async connected(callId) {
    await tellConnected(ledger.connected(callId)).catch(complain);
  },

  async ended(callId, reason) {
    const open = ledger.endedByApp(callId, reason);
    if (!open) return;
    // An answer the system is still waiting on has to be settled first.
    if (open.requestId && Platform.OS === 'ios') await Calls.failIncomingCallConnected(open.sessionId, open.requestId).catch(complain);
    await Calls.reportCallEnded(open.sessionId, systemReason[reason]).catch(complain);
  },

  async setMuted(callId, muted) {
    const sessionId = ledger.requestMute(callId, muted);
    if (!sessionId) return;
    try {
      await Calls.setMuted(sessionId, muted);
    } catch (error) {
      ledger.muteFailed(callId, muted);
      complain(error);
    }
  },
};
