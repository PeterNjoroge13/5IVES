import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ids } from '../lib/testIds';
import { columnWidth, radius, space } from './theme';
import { Txt } from './Txt';
import { useColors } from './useTheme';

/** One short line at the top that goes away by itself. */
let current: { text: string; key: number } | null = null;
const listeners = new Set<() => void>();
const publish = (next: typeof current) => {
  current = next;
  listeners.forEach((fn) => fn());
};
export const notify = (text: string): void => {
  publish({ text, key: Date.now() });
  if (Platform.OS !== 'web') AccessibilityInfo.announceForAccessibility(text);
};

export const NoticeHost = () => {
  const c = useColors();
  const edge = useSafeAreaInsets();
  const notice = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => null,
  );
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => publish(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <View aria-live="polite" pointerEvents="none" style={{ position: 'absolute', top: edge.top + space.m, left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.l }}>
      {notice ? (
        <View testID={ids.notice} style={{ maxWidth: columnWidth - space.xxl, backgroundColor: c.text, borderRadius: radius, paddingHorizontal: space.l, paddingVertical: space.m }}>
          <Txt v="smallStrong" c="bg">{notice.text}</Txt>
        </View>
      ) : null}
    </View>
  );
};
