import { weeksFilled, WEEKS_IN_A_ROUND } from '@app/shared';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useColors } from './useTheme';

const SIZE = 40;
const STROKE = 4;
const OVERLAP = 9;
/** After the screen has settled, so the new week is seen arriving. */
export const WEEK_LANDS_MS = 650;

/** Weeks in a row as five linked rings, yours and your friend's by turns. Decoration: the number is always written beside it. */
export const Weeks = ({ weeks, arriving }: { weeks: number; arriving?: boolean }) => {
  const c = useColors();
  const full = weeksFilled(weeks);
  return (
    <View style={{ flexDirection: 'row' }} aria-hidden pointerEvents="none">
      {Array.from({ length: WEEKS_IN_A_ROUND }, (_, i) => (
        <View key={i} style={{ width: SIZE, height: SIZE, marginLeft: i ? -OVERLAP : 0, zIndex: i < full ? 1 : 0 }}>
          {i < full ? (
            <Week color={i % 2 ? c.friend : c.me} arriving={!!arriving && i === full - 1} />
          ) : (
            <View style={{ flex: 1, borderRadius: SIZE, borderWidth: 1.5, borderColor: c.line, margin: STROKE / 2 }} />
          )}
        </View>
      ))}
    </View>
  );
};

const Week = ({ color, arriving }: { color: string; arriving: boolean }) => {
  const still = useReducedMotion();
  const there = useSharedValue(arriving && !still ? 0 : 1);
  useEffect(() => {
    if (arriving && !still) there.value = withDelay(WEEK_LANDS_MS, withSpring(1, { damping: 11, stiffness: 170 }));
  }, [arriving, still, there]);
  const style = useAnimatedStyle(() => ({ opacity: Math.min(1, there.value * 2), transform: [{ scale: 0.3 + there.value * 0.7 }] }));
  return <Animated.View style={[{ flex: 1, borderRadius: SIZE, borderWidth: STROKE, borderColor: color }, style]} />;
};
