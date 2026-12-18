import { useEffect, useId } from 'react';
import { View } from 'react-native';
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
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import type { DuckMood } from '@/lib/dosey';
import art from '@/theme/dosey-art.json';
import { motion } from '@/theme';

const { colors: C, paths: P, eye: E, cheek: K, capsuleRotate: R } = art;

type Props = {
  mood: DuckMood;
  size?: number;
  /** Colour of the pill half of Dosey's capsule wing: the medicine's colour. */
  pill?: string | null;
  /** Gentle bob. Off when the phone asks for reduced motion. */
  animate?: boolean;
};

const MOOD_LABEL: Record<DuckMood, string> = {
  happy: 'happy',
  reminding: 'reminding you',
  worried: 'worried',
  sleepy: 'sleepy',
  proud: 'proud',
  concerned: 'concerned',
};

function Line({ d, w = 5, c = C.ink, opacity }: { d: string; w?: number; c?: string; opacity?: number }) {
  return (
    <Path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />
  );
}

/**
 * Dosey, drawn from src/theme/dosey-art.json: the same art as the app icon,
 * the splash screen and the lock-screen alarm.
 */
export function Dosey({ mood, size = 140, pill, animate = true }: Props) {
  const clipId = `dosey-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const reduceMotion = useReducedMotion();
  const bob = useSharedValue(0);
  const urgent = mood === 'reminding' || mood === 'worried';

  useEffect(() => {
    if (!animate || reduceMotion) {
      cancelAnimation(bob);
      bob.value = 0;
      return;
    }
    const amount = (urgent ? 0.05 : 0.025) * size;
    const duration = urgent ? motion.bobUrgent : motion.bobCalm;
    bob.value = withRepeat(
      withSequence(
        withTiming(-amount, { duration, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    return () => cancelAnimation(bob);
  }, [animate, reduceMotion, urgent, size, bob]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  const rot = `rotate(${R.angle} ${R.cx} ${R.cy})`;
  const openEye = mood === 'reminding' || mood === 'worried' || mood === 'concerned';

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Dosey the duck, ${MOOD_LABEL[mood]}`}>
      <Animated.View style={style}>
        <Svg width={size} height={size} viewBox="0 0 200 200">
          <Defs>
            <ClipPath id={clipId}>
              <Path d={P.capsule} />
            </ClipPath>
          </Defs>
          <Path d={P.body} fill={C.body} />
          <Path d={P.belly} fill={C.shade} opacity={0.55} />
          <Path d={P.tuft} fill={C.body} />
          <Path d={P.head} fill={C.body} />
          <Path d={P.beak} fill={C.beak} />
          <Line d={P.mouth} w={3} c={C.beakLine} />
          {openEye ? (
            <G>
              <Ellipse cx={E.cx} cy={E.cy} rx={E.rx} ry={E.ry} fill={C.ink} />
              <Circle cx={E.shineX} cy={E.shineY} r={E.shineR} fill="#FFFFFF" />
            </G>
          ) : (
            <Line d={mood === 'sleepy' ? P.eyeClosed : P.eyeHappy} />
          )}
          <Ellipse cx={K.cx} cy={K.cy} rx={K.rx} ry={K.ry} fill={C.cheek} opacity={K.opacity} />
          <G transform={rot}>
            <G clipPath={`url(#${clipId})`}>
              <Rect x={50} y={108} width={46} height={48} fill={C.capsuleLight} />
              <Rect x={96} y={108} width={50} height={48} fill={pill || C.beak} />
            </G>
            <Line d={P.capsuleShine} c="#FFFFFF" opacity={0.55} />
            <Path d={P.capsule} fill="none" stroke={C.ink} strokeOpacity={0.12} strokeWidth={2} />
          </G>
          {mood === 'worried' ? (
            <G>
              <Line d={P.browWorried} w={4} />
              <Path d={P.sweat} fill={C.sweat} />
            </G>
          ) : null}
          {mood === 'concerned' ? <Line d={P.browConcerned} w={4} /> : null}
          {mood === 'sleepy' ? (
            <G>
              <Line d={P.zBig} w={4} />
              <Line d={P.zSmall} w={3.5} />
            </G>
          ) : null}
          {mood === 'proud' ? (
            <G>
              <Line d={P.ribbon} w={6} c={C.ribbon} />
              <Path d={P.medal} fill={C.medal} stroke={C.medalLine} strokeWidth={3} />
            </G>
          ) : null}
        </Svg>
      </Animated.View>
    </View>
  );
}
