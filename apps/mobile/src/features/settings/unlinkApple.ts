import * as Apple from 'expo-apple-authentication';
import { Platform } from 'react-native';
import { env } from '../../lib/env';
import { auth } from '../../lib/firebase';

/**
 * Apple requires that deleting an account also removes the app from the person's Apple account. Only Apple
 * can hand out the code for that, so it asks them to confirm once more. Firebase's library can only do this
 * in a browser, so this makes the same request itself. Written but needs a real phone.
 * False means they closed Apple's window.
 */
export const unlinkApple = async (): Promise<boolean> => {
  const user = auth.currentUser;
  if (Platform.OS !== 'ios' || env.backend !== 'live' || !user?.providerData.some((p) => p.providerId === 'apple.com')) return true;
  try {
    const { authorizationCode } = await Apple.signInAsync();
    if (!authorizationCode) throw new Error('Apple sent no code');
    const res = await fetch(`https://identitytoolkit.googleapis.com/v2/accounts:revokeToken?key=${env.firebase.apiKey}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        providerId: 'apple.com',
        tokenType: 'CODE',
        token: authorizationCode,
        redirectUri: `https://${env.firebase.authDomain}/__/auth/handler`,
        idToken: await user.getIdToken(),
      }),
    });
    if (!res.ok) throw new Error(`Apple unlink failed (${res.status})`);
  } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') return false;
    // The account must still go. They can also remove the app themselves in their Apple settings.
    console.warn(e instanceof Error ? e.message : 'Apple unlink failed');
  }
  return true;
};
