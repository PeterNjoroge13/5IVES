import { useSyncExternalStore } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { phoneStorage } from './storage';

/** Light, dark, or whatever the phone is set to. A choice for this phone only, so it never leaves it. */
export type Look = 'auto' | 'light' | 'dark';
const isLook = (v: string | null): v is Look => v === 'auto' || v === 'light' || v === 'dark';

let look: Look = 'auto';
let loaded = false;
const listeners = new Set<() => void>();
const apply = (next: Look) => {
  look = next;
  // Also tells the phone, so its keyboard and dialogs match.
  if (Platform.OS !== 'web') Appearance.setColorScheme(next === 'auto' ? 'unspecified' : next);
  listeners.forEach((fn) => fn());
};
void phoneStorage.get('look').catch(() => null).then((saved) => {
  loaded = true;
  apply(isLook(saved) ? saved : 'auto');
});

export const setLook = (next: Look): void => {
  apply(next);
  void phoneStorage.set('look', next);
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const useLook = (): Look => useSyncExternalStore(subscribe, () => look, () => look);
export const useLookReady = (): boolean => useSyncExternalStore(subscribe, () => loaded, () => loaded);
export const useDarkWanted = (): boolean => {
  const system = useColorScheme();
  const chosen = useLook();
  return chosen === 'auto' ? system === 'dark' : chosen === 'dark';
};
