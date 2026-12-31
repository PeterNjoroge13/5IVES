import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { call } from './api';
import { getDeviceId } from './device';
import { auth } from './firebase';

interface AuthState {
  /** undefined until the saved sign-in has been checked. */
  uid: string | null | undefined;
  /** From Apple or Google, to fill in the name for a new person. */
  suggestedName: string;
}
const Context = createContext<AuthState>({ uid: undefined, suggestedName: '' });

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>({ uid: undefined, suggestedName: '' });
  useEffect(
    () => onAuthStateChanged(auth, (user) => setState({ uid: user?.uid ?? null, suggestedName: user?.displayName ?? '' })),
    [],
  );
  return <Context value={useMemo(() => state, [state])}>{children}</Context>;
};
export const useAuth = (): AuthState => use(Context);

/** Tells the server to stop ringing this phone, then signs out even if that didn't get through. */
export const signOut = async (): Promise<void> => {
  const giveUp = new Promise((r) => setTimeout(r, 3000));
  await Promise.race([getDeviceId().then((deviceId) => call('unregisterDevice', { deviceId })), giveUp]).catch(() => undefined);
  await firebaseSignOut(auth);
};

/** "Apple, maya@example.com", so people with more than one account know which this is. */
export const signedInWith = (): string | null => {
  const from = auth.currentUser?.providerData[0];
  const provider = from?.providerId === 'apple.com' ? 'Apple' : from?.providerId === 'google.com' ? 'Google' : null;
  return [provider, from?.email].filter(Boolean).join(', ') || null;
};
