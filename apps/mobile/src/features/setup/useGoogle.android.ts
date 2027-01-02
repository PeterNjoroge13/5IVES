import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { env } from '../../lib/env';
import { playToken } from './googleToken';
import type { AskGoogle } from './useGoogle';

const ask: AskGoogle = () => {
  GoogleSignin.configure({ webClientId: env.googleWebClientId });
  return playToken(GoogleSignin);
};
/** On Android: the phone's own list of Google accounts. Google no longer lets Android apps use its web page for this. */
export const useGoogle = (): AskGoogle | null => (env.googleWebClientId ? ask : null);
