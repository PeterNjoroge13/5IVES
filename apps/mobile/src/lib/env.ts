/** Read once. Expo replaces EXPO_PUBLIC_ values at build time, so each must be written out in full. */
const pick = <T extends string>(value: string | undefined, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const env = {
  /** "emulator" talks to this computer. "live" talks to a real Firebase project. */
  backend: pick(process.env.EXPO_PUBLIC_BACKEND, ['emulator', 'live'] as const, 'emulator'),
  /** The play version: the whole app in one page, with sample people and no server. See scripts/build-play.mjs. */
  play: process.env.EXPO_PUBLIC_PLAY === 'on',
  emulatorHost: process.env.EXPO_PUBLIC_EMULATOR_HOST ?? '127.0.0.1',
  callUI: pick(process.env.EXPO_PUBLIC_CALL_UI, ['local', 'system'] as const, 'local'),
  callMedia: pick(process.env.EXPO_PUBLIC_CALL_MEDIA, ['local', 'livekit'] as const, 'local'),
  /** Finding friends in the phone's contacts. Turn on only once the server can send texts. */
  contacts: pick(process.env.EXPO_PUBLIC_CONTACTS, ['on', 'off'] as const, 'off'),
  /** Shows the sign-in for the people who check the app at Apple and Google. The server decides who it works for. */
  reviewSignIn: process.env.EXPO_PUBLIC_REVIEW_SIGNIN === 'on',
  /** Where scripts/take-shots.mjs listens, in a build made for App Store pictures. Never with a real server. */
  shots: process.env.EXPO_PUBLIC_SHOTS ?? '',
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  firebase: {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? 'demo-key',
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'demo-friendcall.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'demo-friendcall',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? 'demo-app',
  },
} as const;

if (env.shots && env.backend === 'live') throw new Error('App Store pictures use made-up people, never a real server.');
if (env.play && env.backend === 'live') throw new Error('The play version never talks to a real server.');
if (env.backend === 'live' && (env.callUI === 'local' || env.callMedia === 'local'))
  throw new Error('The local call stand-ins only work with the emulators. Set EXPO_PUBLIC_CALL_UI=system and EXPO_PUBLIC_CALL_MEDIA=livekit.');
