import { FirebaseError } from 'firebase/app';
import { GoogleAuthProvider, OAuthProvider, signInWithPopup, type AuthProvider } from 'firebase/auth';
import { env } from '../../lib/env';
import { auth } from '../../lib/firebase';
import type { SocialAuth } from './socialAuth';

const popup = (provider: AuthProvider) => async (): Promise<boolean> => {
  try {
    await signInWithPopup(auth, provider);
    return true;
  } catch (e) {
    if (e instanceof FirebaseError && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return false;
    throw e;
  }
};
const social: SocialAuth = {
  apple: popup(new OAuthProvider('apple.com')),
  google: env.googleWebClientId ? popup(new GoogleAuthProvider()) : null,
};
export const useSocialAuth = (): SocialAuth => social;
