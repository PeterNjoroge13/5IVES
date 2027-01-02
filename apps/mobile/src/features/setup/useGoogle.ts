import { exchangeCodeAsync } from 'expo-auth-session';
import { discovery, useIdTokenAuthRequest } from 'expo-auth-session/providers/google';
import { useMemo } from 'react';
import { env } from '../../lib/env';
import { googleToken } from './googleToken';

/** Asks for the ID token Firebase needs. It gives null when the person closed the window. */
export type AskGoogle = () => Promise<string | null>;

/** On iPhone: Google's own page, in the phone's browser. null when this build isn't set up for it. */
export const useGoogle = (): AskGoogle | null => {
  const configured = !!env.googleWebClientId && !!env.googleIosClientId;
  const [request, , prompt] = useIdTokenAuthRequest({
    clientId: env.googleWebClientId || 'not-set-up',
    iosClientId: env.googleIosClientId || 'not-set-up',
    // A code works once, and googleToken uses it.
    shouldAutoExchangeCode: false,
  });
  return useMemo(
    () => (configured && request ? async () => googleToken(await prompt(), request, (e) => exchangeCodeAsync(e, discovery)) : null),
    [configured, request, prompt],
  );
};
