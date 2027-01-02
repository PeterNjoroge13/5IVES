import * as Apple from 'expo-apple-authentication';
import { exchangeCodeAsync } from 'expo-auth-session';
import { discovery, useIdTokenAuthRequest } from 'expo-auth-session/providers/google';
import * as Crypto from 'expo-crypto';
import { GoogleAuthProvider, OAuthProvider, signInWithCredential, updateProfile } from 'firebase/auth';
import { useMemo } from 'react';
import { Platform } from 'react-native';
import { env } from '../../lib/env';
import { auth } from '../../lib/firebase';
import { googleToken } from './googleToken';

export interface SocialAuth {
  /** null when this phone or this build can't use it. Resolves false when the person closed the window. */
  apple: (() => Promise<boolean>) | null;
  google: (() => Promise<boolean>) | null;
}

const withApple = async (): Promise<boolean> => {
  const nonce = Crypto.randomUUID();
  try {
    const result = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
    });
    if (!result.identityToken) throw new Error('Apple sent no token');
    const { user } = await signInWithCredential(auth, new OAuthProvider('apple.com').credential({ idToken: result.identityToken, rawNonce: nonce }));
    // Apple only shares the name the very first time.
    const name = [result.fullName?.givenName, result.fullName?.familyName].filter(Boolean).join(' ');
    if (name && !user.displayName) await updateProfile(user, { displayName: name });
    return true;
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
};

export const useSocialAuth = (): SocialAuth => {
  const configured = !!env.googleWebClientId && (Platform.OS !== 'ios' || !!env.googleIosClientId);
  const [request, , prompt] = useIdTokenAuthRequest({
    clientId: env.googleWebClientId || 'not-set-up',
    iosClientId: env.googleIosClientId || 'not-set-up',
    androidClientId: env.googleWebClientId || 'not-set-up',
    // A code works once, and googleToken uses it.
    shouldAutoExchangeCode: false,
  });
  return useMemo(
    () => ({
      apple: Platform.OS === 'ios' ? withApple : null,
      google:
        configured && request
          ? async () => {
              const token = await googleToken(await prompt(), request, (e) => exchangeCodeAsync(e, discovery));
              if (!token) return false;
              await signInWithCredential(auth, GoogleAuthProvider.credential(token));
              return true;
            }
          : null,
    }),
    [configured, request, prompt],
  );
};
