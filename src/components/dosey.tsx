import { useEffect } from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { DuckMood } from '@/lib/dosey';
import { motion } from '@/theme';

/** Dosey's three pictures. Each is a square with Dosey's feet on the same line. */
export const DOSEY_PICTURES: Record<'happy' | 'sad' | 'waiting', ImageSourcePropType> = {
  happy: require('../../assets/images/dosey/dosey-happy.png'),
  sad: require('../../assets/images/dosey/dosey-sad.png'),
  waiting: require('../../assets/images/dosey/dosey-waiting.png'),
};

export type DoseyPicture = keyof typeof DOSEY_PICTURES;

/**
 * Which picture shows each mood: happy when all is well or nothing is due,
 * waiting while a dose is due (or a refill is), sad once a dose is late.
 */
export const MOOD_PICTURE: Record<DuckMood, DoseyPicture> = {
  happy: 'happy',
  proud: 'happy',
  sleepy: 'happy',
  reminding: 'waiting',
  concerned: 'waiting',
  worried: 'sad',
};

type Props = {
  mood: DuckMood;
  size?: number;
  /** Gentle bob. Off when the phone asks for reduced motion. */
  animate?: boolean;
};

const MOOD_LABEL: Record<DuckMood, string> = {
  happy: 'happy',
  reminding: 'waiting for your dose',
  worried: 'sad that a dose is late',
  sleepy: 'relaxing',
  proud: 'proud',
  concerned: 'concerned',
};

/** Dosey, from the happy, sad and waiting pictures in assets/images/dosey. */
export function Dosey({ mood, size = 140, animate = true }: Props) {
  const reduceMotion = useReducedMotion();
  const bob = useSharedValue(0);
  const urgent = mood === 'reminding';
  const down = mood === 'worried';

  useEffect(() => {
    if (!animate || reduceMotion) {
      cancelAnimation(bob);
      bob.value = 0;
      return;
    }
    // Quick little hops while a dose is due, a slow heavy sway when sad.
    const amount = (urgent ? 0.05 : down ? 0.015 : 0.025) * size;
    const duration = urgent ? motion.bobUrgent : down ? motion.bobCalm * 1.6 : motion.bobCalm;
    bob.value = withRepeat(
      withSequence(
        withTiming(-amount, { duration, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    return () => cancelAnimation(bob);
  }, [animate, reduceMotion, urgent, down, size, bob]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Dosey the duck, ${MOOD_LABEL[mood]}`}>
      <Animated.View style={style}>
        <Image source={DOSEY_PICTURES[MOOD_PICTURE[mood]]} style={{ width: size, height: size }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}
