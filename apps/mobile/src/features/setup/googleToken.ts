/** What the sign-in page sent back. Only the parts used here. */
export interface Answer {
  type: string;
  params?: Record<string, string>;
}
export interface Exchange {
  code: string;
  clientId: string;
  redirectUri: string;
  extraParams: { code_verifier: string };
}

/**
 * On a phone, Google answers with a code, and the ID token that Firebase needs has to be asked for with it. The library
 * does that too, but only tells the component that shows the page, never the button press that is waiting for it.
 * null means the person closed the window.
 */
export const googleToken = async (
  answer: Answer,
  asked: { clientId: string; redirectUri: string; codeVerifier?: string },
  exchange: (e: Exchange) => Promise<{ idToken?: string }>,
): Promise<string | null> => {
  if (answer.type === 'cancel' || answer.type === 'dismiss') return null;
  const code = answer.params?.code;
  if (answer.type !== 'success' || !code || !asked.codeVerifier) throw new Error('Google sent no code');
  const { idToken } = await exchange({ code, clientId: asked.clientId, redirectUri: asked.redirectUri, extraParams: { code_verifier: asked.codeVerifier } });
  if (!idToken) throw new Error('Google sent no token');
  return idToken;
};

/** The parts of Google's Android library used here. */
export interface PlayServices {
  hasPlayServices(o: { showPlayServicesUpdateDialog: boolean }): Promise<boolean>;
  signOut(): Promise<null>;
  signIn(): Promise<{ type: 'success'; data: { idToken: string | null } } | { type: 'cancelled' }>;
}
/** On Android. Without forgetting the last account first, someone with two could never pick the other one. */
export const playToken = async (google: PlayServices): Promise<string | null> => {
  await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
  await google.signOut().catch(() => null);
  const answer = await google.signIn();
  if (answer.type === 'cancelled') return null;
  if (!answer.data.idToken) throw new Error('Google sent no token');
  return answer.data.idToken;
};
