import * as Haptics from 'expo-haptics';

/** On a phone the stand-in taps instead of playing a sound. The real call screen rings properly. */
let timer: ReturnType<typeof setInterval> | null = null;

const tap = () => {
  const hit = () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
  hit();
  setTimeout(hit, 180);
};

export const startRingtone = (): void => {
  stopRingtone();
  tap();
  timer = setInterval(tap, 1600);
};
export const stopRingtone = (): void => {
  if (timer) clearInterval(timer);
  timer = null;
};
