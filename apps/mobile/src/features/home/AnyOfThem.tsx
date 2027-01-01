import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import type { Friend } from '../../lib/data';
import { Avatar } from '../../ui';

const EACH_MS = 3200;
const FADE_MS = 700;

/**
 * Who could it be? The faces of everyone it could be, one after another, in the friend's ring.
 * It knows nothing about the plan: it only ever gets the person's own list of friends, and starts anywhere in it.
 */
export const AnyOfThem = ({ people, size }: { people: readonly Friend[]; size: number }) => {
  const still = useReducedMotion();
  const focused = useIsFocused();
  const [turn, setTurn] = useState(() => Math.floor(Math.random() * 1000));
  const many = people.length > 1;
  useEffect(() => {
    if (!many || still || !focused) return;
    const timer = setInterval(() => setTurn((t) => t + 1), EACH_MS);
    return () => clearInterval(timer);
  }, [many, still, focused]);
  const friend = people[turn % Math.max(1, people.length)];
  // A single still face out of several would look like an answer.
  if (!friend || (many && still)) return null;
  const face = <Avatar uid={friend.uid} name={friend.name} photoURL={friend.photoURL} tint={friend.tint} size={size} />;
  if (!many) return face;
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View key={friend.uid} entering={FadeIn.duration(FADE_MS)} exiting={FadeOut.duration(FADE_MS)} style={StyleSheet.absoluteFill}>{face}</Animated.View>
    </View>
  );
};
