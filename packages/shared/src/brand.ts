/** Everything that changes if the app is renamed. Nothing else may hard-code these. */
export const brand = {
  name: 'Fives',
  /** What the app calls the daily call, used in sentences like "You'll get your five sometime today". */
  callNoun: 'five',
  tagline: 'Five minutes with a friend, once a day.',
  bundleId: 'com.example.friendcall',
  scheme: 'friendcall',
  slug: 'friend-call-app',
  /** Placeholder until a real domain exists. */
  webOrigin: 'https://example.com',
  colors: {
    night: '#10231F',
    paper: '#EFF2E8',
    lamp: '#F2B632',
    tomato: '#D9482F',
  },
} as const;
