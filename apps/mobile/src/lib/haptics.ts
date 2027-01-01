import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const safely = (task: () => Promise<void>) => {
  if (Platform.OS !== 'web') task().catch(() => undefined);
};
export const haptics = {
  /** Two people arriving: a light tap, then a firm one right behind it. */
  connected: () =>
    safely(async () => {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await new Promise((r) => setTimeout(r, 130));
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }),
  ended: () => safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  week: () => safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  fiveWeeks: () => safely(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  choice: () => safely(() => Haptics.selectionAsync()),
};
