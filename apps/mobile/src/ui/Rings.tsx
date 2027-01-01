import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import type { Millis } from '@app/shared';
import { serverClock } from '../lib/clock';
import { columnWidth, space } from './theme';
import { useColors } from './useTheme';

/**
 * The two friends. Yellow is always me, green is always my friend.
 * See the table in docs/DESIGN.md. Only transforms move, so the space it takes never changes.
 */
export type RingsMode = 'apart' | 'ringing' | 'touching' | 'joined' | 'parted';

/** Half the distance between the centers, as a share of one ring's width. */
const REACH: Record<RingsMode, number> = { apart: 0.58, ringing: 0.53, touching: 0.42, joined: 0, parted: 0.6 };
const JOINED_SCALE = 1.5;
/** The friend sits a little higher, like in the app icon. */
const TILT = 0.28;
const STROKE = 5;
/** The countdown ring is cut into five, one piece per minute. */
const CUTS = [0, 72, 144, 216, 288];

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The widest rings that still fit the column when they are apart. */
export const useRingSize = (wanted: number): number => {
  const { width } = useWindowDimensions();
  return Math.min(wanted, Math.floor((Math.min(width, columnWidth) - space.xl * 2) / 2.2));
};

export const ringsHeight = (size: number): number => size * JOINED_SCALE + 8;

export const Rings = ({
  mode,
  size: wanted,
  photo,
  countdown = null,
  level,
}: {
  mode: RingsMode;
  /** Width of one ring while apart. The joined ring is 1.5 times as large. */
  size: number;
  /** Draws the friend's picture at the given width. */
  photo?: (width: number) => ReactNode;
  /** While joined: the ring is in five pieces and burns down until `endsAt`. Null keeps it whole. */
  countdown?: { endsAt: Millis; totalMs: number } | null;
  /** How loud the friend is, 0 to 1. */
  level?: number;
}) => {
  const size = useRingSize(wanted);
  const c = useColors();
  const still = useReducedMotion();
  const reach = useSharedValue(REACH[mode]);
  const scale = useSharedValue(mode === 'joined' ? JOINED_SCALE : 1);
  const drift = useSharedValue(0);
  const left = useSharedValue(1);
  const halo = useSharedValue(0);
  /** One wave, the moment the two become one. 1 is over. */
  const wave = useSharedValue(1);

  useEffect(() => {
    const go = (v: number) => (still ? v : withSpring(v, { damping: 17, stiffness: 90, mass: 1.1 }));
    cancelAnimation(reach);
    if (mode === 'ringing' && !still) {
      const beat = { duration: 420, easing: Easing.inOut(Easing.quad) };
      reach.value = withRepeat(
        withSequence(withTiming(0.45, beat), withTiming(0.54, beat), withTiming(0.45, beat), withDelay(340, withTiming(0.56, beat))),
        -1,
      );
    } else reach.value = go(REACH[mode]);
    scale.value = go(mode === 'joined' ? JOINED_SCALE : 1);

    cancelAnimation(drift);
    if ((mode === 'apart' || mode === 'parted') && !still)
      drift.value = withRepeat(withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }), -1, true);
    else drift.value = still ? 0.5 : withTiming(0.5, { duration: 300 });
  }, [mode, still, reach, scale, drift]);

  useEffect(() => {
    if (mode !== 'joined' || still) return;
    wave.value = 0;
    wave.value = withDelay(220, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [mode, still, wave]);

  const endsAt = countdown?.endsAt ?? null;
  const totalMs = countdown?.totalMs ?? 1;
  useEffect(() => {
    cancelAnimation(left);
    if (endsAt === null) {
      left.value = still ? 1 : withTiming(1, { duration: 700 });
      return;
    }
    const sync = () => {
      const rest = Math.max(0, endsAt - serverClock.now());
      left.value = Math.min(1, rest / totalMs);
      if (!still) left.value = withTiming(0, { duration: rest, easing: Easing.linear });
    };
    sync();
    // Catches a phone that slept, and moves in steps when motion is reduced.
    const timer = setInterval(sync, still ? 1000 : 5000);
    return () => clearInterval(timer);
  }, [endsAt, totalMs, still, left]);

  useEffect(() => {
    halo.value = still ? 0 : withTiming(level ?? 0, { duration: 150 });
  }, [level, still, halo]);

  const friendStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: reach.value * size }, { translateY: (-reach.value * TILT + (drift.value - 0.5) * 0.07 * Math.min(1, reach.value * 2)) * size }],
  }));
  const meStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -reach.value * size }, { translateY: (reach.value * TILT - (drift.value - 0.5) * 0.07 * Math.min(1, reach.value * 2)) * size }, { rotate: '-90deg' }],
  }));
  const groupStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const haloStyle = useAnimatedStyle(() => ({ opacity: halo.value * 0.5, transform: [{ scale: 1 + halo.value * 0.07 }] }));

  const waveStyle = useAnimatedStyle(() => ({ opacity: wave.value === 0 ? 0 : (1 - wave.value) * 0.9, transform: [{ scale: 1 + wave.value * 0.5 }] }));

  const r = (size - STROKE) / 2;
  const around = 2 * Math.PI * r;
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - left.value) }));

  const box = { width: size, height: size };
  const joined = mode === 'joined';
  return (
    <View style={{ height: ringsHeight(size), alignItems: 'center', justifyContent: 'center' }} aria-hidden pointerEvents="none">
      <Animated.View style={[box, groupStyle]}>
        {joined ? <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: STROKE * 0.6, borderColor: c.me }, waveStyle]} /> : null}
        <Animated.View style={[StyleSheet.absoluteFill, friendStyle]}>
          {joined ? (
            <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: STROKE * 1.6, borderColor: c.friend }, haloStyle]} />
          ) : null}
          <Svg {...box}>
            <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={joined ? c.line : c.friend} strokeWidth={STROKE} />
          </Svg>
          {photo ? <View style={[StyleSheet.absoluteFill, styles.center]}>{photo(Math.round(size - STROKE * 2 - 10))}</View> : null}
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, meStyle]}>
          <Svg {...box}>
            <AnimatedCircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={c.me} strokeWidth={STROKE} strokeDasharray={[around, around]} animatedProps={arcProps} />
            {joined && countdown ? CUTS.map((a) => (
              <Line key={a} x1={size - STROKE * 1.5} x2={size + 1} y1={size / 2} y2={size / 2} stroke={c.bg} strokeWidth={STROKE * 0.7} transform={`rotate(${a} ${size / 2} ${size / 2})`} />
            )) : null}
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
