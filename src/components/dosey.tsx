import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { DuckMood } from '@/lib/dosey';

const MOOD_PROP: Record<DuckMood, string> = {
  happy: '💦',
  reminding: '💊',
  worried: '❓',
  sleepy: '💤',
  proud: '🏅',
  concerned: '📦',
};

type Props = { mood: DuckMood; size?: number; color?: string };

/**
 * Dosey, drawn with plain views so it needs no image assets yet.
 * A Lottie or Rive animation can replace this later without changing callers.
 */
export function Dosey({ mood, size = 140, color = '#F6C445' }: Props) {
  const bob = useSharedValue(0);
  const urgent = mood === 'reminding' || mood === 'worried';

  useEffect(() => {
    const amount = urgent ? 8 : 4;
    const duration = urgent ? 260 : 1200;
    bob.value = withRepeat(
      withSequence(withTiming(-amount, { duration }), withTiming(0, { duration })),
      -1,
      true,
    );
  }, [bob, urgent]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const s = size / 140;
  const eyeClosed = mood === 'sleepy';

  return (
    <View style={{ width: size, height: size * 0.95 }} accessibilityLabel={`Dosey the duck, ${mood}`}>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        {/* body */}
        <View
          style={{
            position: 'absolute',
            left: 18 * s,
            top: 62 * s,
            width: 110 * s,
            height: 64 * s,
            borderRadius: 40 * s,
            borderTopLeftRadius: 60 * s,
            backgroundColor: color,
          }}
        />
        {/* wing */}
        <View
          style={{
            position: 'absolute',
            left: 58 * s,
            top: 78 * s,
            width: 50 * s,
            height: 30 * s,
            borderRadius: 20 * s,
            backgroundColor: 'rgba(0,0,0,0.08)',
          }}
        />
        {/* head */}
        <View
          style={{
            position: 'absolute',
            left: 14 * s,
            top: 18 * s,
            width: 60 * s,
            height: 60 * s,
            borderRadius: 30 * s,
            backgroundColor: color,
          }}
        />
        {/* beak */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 46 * s,
            width: 30 * s,
            height: 14 * s,
            borderRadius: 8 * s,
            backgroundColor: '#F28C28',
          }}
        />
        {/* eye */}
        <View
          style={{
            position: 'absolute',
            left: 32 * s,
            top: eyeClosed ? 40 * s : 34 * s,
            width: 10 * s,
            height: eyeClosed ? 3 * s : 12 * s,
            borderRadius: 6 * s,
            backgroundColor: '#1F2933',
          }}
        />
        {/* cheek */}
        <View
          style={{
            position: 'absolute',
            left: 44 * s,
            top: 50 * s,
            width: 12 * s,
            height: 7 * s,
            borderRadius: 4 * s,
            backgroundColor: 'rgba(242,107,107,0.45)',
          }}
        />
      </Animated.View>
      <Text style={{ position: 'absolute', right: 0, top: 0, fontSize: 30 * s }}>{MOOD_PROP[mood]}</Text>
    </View>
  );
}
