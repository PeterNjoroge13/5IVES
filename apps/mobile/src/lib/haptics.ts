import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const safely = (task: () => Promise<void>) => {
  if (Platform.OS !== 'web') task().catch(() => undefined);
};
export const haptics = {
  connected: () => safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  ended: () => safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  choice: () => safely(() => Haptics.selectionAsync()),
};
