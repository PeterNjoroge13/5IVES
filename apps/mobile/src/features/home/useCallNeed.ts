import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { callPermissions } from '../../calling/real/permissions';

/** The one thing to fix first. Without a microphone there is no call at all. */
export type CallNeed = 'microphone' | 'notifications';

const check = async (): Promise<CallNeed | null> => {
  if ((await callPermissions.microphone()) !== 'granted') return 'microphone';
  return (await callPermissions.notifications()) === 'granted' ? null : 'notifications';
};

/** What a call needs and this phone doesn't allow. Looks again on every visit, since settings can change outside the app. */
export const useCallNeed = (): { need: CallNeed | null; turnOn: () => void } => {
  const [need, setNeed] = useState<CallNeed | null>(null);
  const look = useCallback(() => {
    // Only a hint, so a failure says nothing.
    check().then(setNeed, () => setNeed(null));
  }, []);
  useFocusEffect(
    useCallback(() => {
      look();
      const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
      return () => sub.remove();
    }, [look]),
  );
  const turnOn = useCallback(() => {
    void (async () => {
      if (!need) return;
      const mic = need === 'microphone';
      const state = await (mic ? callPermissions.microphone() : callPermissions.notifications());
      if (state !== 'ask') await callPermissions.openSettings();
      else await (mic ? callPermissions.askMicrophone() : callPermissions.askNotifications());
      look();
    })().catch(() => undefined);
  }, [need, look]);
  return { need, turnOn };
};
