import type { CallDoc } from '@app/shared';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, use, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { callMedia, nativeCallUI } from '../../calling';
import { onTalkingLevel } from '../../calling/local/talking';
import { CallSession, type SessionView } from '../../calling/session';
import { call as api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { serverClock } from '../../lib/clock';
import { SOMEONE, useData, type Friend } from '../../lib/data';
import { getDeviceId } from '../../lib/device';
import { toAppError } from '../../lib/errors';
import { db } from '../../lib/firebase';
import { haptics } from '../../lib/haptics';
import { useNow } from '../../lib/now';
import { DialogsAllowed, notify } from '../../ui';
import { AfterCallView } from './AfterCallView';
import { IncomingView, type CallFace } from './IncomingView';
import { InCallView } from './InCallView';

const watchCall = (callId: string, onCall: (c: CallDoc | null) => void): (() => void) => {
  let stop = () => undefined as void;
  let again: ReturnType<typeof setTimeout> | null = null;
  let over = false;
  const listen = () => {
    stop = onSnapshot(
      doc(db, 'calls', callId),
      (s) => onCall((s.data() as CallDoc | undefined) ?? null),
      () => {
        if (!over) again = setTimeout(listen, 2000);
      },
    );
  };
  listen();
  return () => {
    over = true;
    if (again) clearTimeout(again);
    stop();
  };
};

const saveNote = (friendUid: string) => async (note: string) => {
  await api('setFriendNote', { friendUid, note });
};

const Session = createContext<CallSession | null>(null);
const nobody = () => () => undefined;

/** "Call now". Resolves with a sentence if it couldn't start. */
export const useCallFriend = (): ((uid: string) => Promise<string | null>) => {
  const session = use(Session);
  return useCallback(async (uid) => session?.callFriend(uid) ?? null, [session]);
};

/** Runs the call for whoever is signed in, and draws it over everything else. */
export const CallProvider = ({ children }: { children: ReactNode }) => {
  const { uid } = useAuth();
  const { me, callState, person, friends } = useData();
  const [session, setSession] = useState<CallSession | null>(null);
  const personNow = useRef(person);
  useEffect(() => {
    personNow.current = person;
  }, [person]);
  const active = !!me?.onboardingComplete;

  useEffect(() => {
    if (!uid || !active) return;
    let mine: CallSession | null = null;
    let stopPush = () => undefined as void;
    let gone = false;
    void getDeviceId().then((deviceId) => {
      if (gone) return;
      mine = new CallSession({
        uid,
        deviceId,
        api: {
          answerCall: (i) => api('answerCall', i),
          declineCall: (i) => api('declineCall', i),
          markConnected: (i) => api('markConnected', i),
          voteExtend: (i) => api('voteExtend', i),
          hangUp: (i) => api('hangUp', i),
          tryFallback: (i) => api('tryFallback', i),
          startCallback: (i) => api('startCallback', i),
        },
        watchCall,
        person: (id) => personNow.current(id),
        media: callMedia,
        ui: nativeCallUI,
        clock: serverClock,
        explain: toAppError,
      });
      mine.start();
      setSession(mine);
      stopPush = nativeCallUI.registerPush((tokens) => {
        const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
        const send = (triesLeft: number) => {
          if (gone) return;
          api('registerDevice', { deviceId, platform, ...tokens }).catch(() => {
            if (triesLeft > 0) setTimeout(() => send(triesLeft - 1), 5000);
          });
        };
        send(5);
      });
    });
    return () => {
      gone = true;
      stopPush();
      mine?.stop();
      setSession(null);
    };
  }, [uid, active]);

  useEffect(() => session?.onState(callState), [session, callState]);

  const view = useSyncExternalStore(session?.subscribe ?? nobody, () => session?.getView() ?? null, () => null);
  const showing = !!view && view.phase !== 'idle' && !(view.phase === 'incoming' && nativeCallUI.systemScreen);
  return (
    <Session value={session}>
      <View style={{ flex: 1 }} aria-hidden={showing} importantForAccessibility={showing ? 'no-hide-descendants' : 'auto'} {...(Platform.OS === 'web' ? { inert: showing } : {})}>
        <DialogsAllowed value={!showing}>{children}</DialogsAllowed>
      </View>
      {showing && session ? (
        <View style={StyleSheet.absoluteFill}>
          <Showing session={session} view={view} person={person} friendship={friends.find((f) => f.uid === view.friendUid)} />
        </View>
      ) : null}
    </Session>
  );
};

const Showing = ({ session, view, person, friendship }: { session: CallSession; view: SessionView; person: (uid: string) => { name: string; photoURL: string | null; tint?: number | null }; friendship?: Friend }) => {
  const { phase, call } = view;
  const now = useNow(phase === 'active' ? 250 : null);
  const [level, setLevel] = useState(0);
  const [askingStarter, setAskingStarter] = useState(false);
  useEffect(() => onTalkingLevel(setLevel), []);
  useEffect(() => {
    if (phase === 'active') haptics.connected();
    if (phase === 'over') haptics.ended();
  }, [phase]);
  // A call isn't a page to go back from.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  const friend: CallFace = view.friendUid ? { uid: view.friendUid, ...person(view.friendUid) } : { uid: '', name: SOMEONE, photoURL: null };
  if (phase === 'incoming') return <IncomingView friend={friend} error={view.error} onAnswer={() => void session.answer()} onDecline={() => session.decline()} />;
  if (phase === 'over') {
    const f = friendship?.friendship;
    // The call and the friendship arrive separately. Until both are here, the totals are the old ones.
    const together = f && call?.endedAt != null && (f.lastTalkedAt ?? 0) >= call.endedAt ? f : null;
    return <AfterCallView friend={friend} call={call} together={together} note={friendship?.note} onNote={friendship ? saveNote(friendship.uid) : undefined} canTryElse={view.canTryElse} busy={view.tryingElse} error={view.error} onDone={() => session.dismiss()} onTryElse={() => void session.tryElse()} />;
  }
  return (
    <InCallView
      friend={friend}
      note={friendship?.note}
      state={view}
      now={now}
      level={level}
      askingStarter={askingStarter}
      onStarter={() => {
        if (!view.callId) return;
        haptics.choice();
        setAskingStarter(true);
        // It arrives on both phones through the call itself.
        api('nextStarter', { callId: view.callId, after: call?.starter ?? null })
          .catch((e: unknown) => notify(toAppError(e).message))
          .finally(() => setAskingStarter(false));
      }}
      onKeepTalking={() => {
        haptics.choice();
        void session.keepTalking();
      }}
      onMute={(on) => session.setMuted(on)}
      onSpeaker={(on) => session.setSpeaker(on)}
      onHangUp={() => session.hangUp()}
    />
  );
};
