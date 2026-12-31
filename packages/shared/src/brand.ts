/** Everything that changes if the app is renamed. Nothing else may hard-code these. */
export const brand = {
  name: 'Ring',
  /** What the app calls one call, used in sentences like "You'll get a ring sometime today". */
  callNoun: 'ring',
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
