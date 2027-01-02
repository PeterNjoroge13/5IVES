import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Has VoiceOver say something that changed by itself. Android and browsers do this on their own for live regions and
 * alerts, but iPhone has neither. Does nothing when VoiceOver is off.
 */
export const useSpoken = (text: string | null | undefined): void => {
  useEffect(() => {
    if (Platform.OS === 'ios' && text) AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  }, [text]);
};
