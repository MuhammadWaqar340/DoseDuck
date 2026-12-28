import { useEffect } from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { DOSEY_PICTURES } from '@/components/dosey';
import { motion, useTheme } from '@/theme';

/**
 * DoseDuck's own loader ("Dosey waddle"), in place of the phone's spinner.
 *
 * - `LoadingDots`: three dots that pulse in turn. Buttons use these.
 * - `DoseyLoader`: doctor Dosey bobbing and swaying over a soft shadow, with the
 *   dots below on full screens, or a small Dosey on its own inside a card.
 *
 * Only opacity and transforms move, on the UI thread, so it stays smooth on
 * low-end phones. With Reduce motion on, Dosey stands still and the dots only fade.
 */

const EASE = Easing.inOut(Easing.quad);
/** One dot pulse: up, down, then a short rest, so the three read as a wave. */
const DOT_UP = 480;
const DOT_DOWN = 480;
const DOT_REST = 240;
const DOT_STAGGER = 200;
/** With Reduce motion: a slower fade, no growing. */
const FADE = 800;

type DotsProps = {
  color: string;
  /** Diameter of each dot. The gap between them is the same. */
  size?: number;
  style?: StyleProp<ViewStyle>;
};

function Dot({ index, color, size, reduceMotion }: { index: number; color: string; size: number; reduceMotion: boolean }) {
  const p = useSharedValue(0);

  useEffect(() => {
    const pulse = reduceMotion
      ? withSequence(withTiming(1, { duration: FADE, easing: EASE }), withTiming(0, { duration: FADE, easing: EASE }))
      : withSequence(
          withTiming(1, { duration: DOT_UP, easing: EASE }),
          withTiming(0, { duration: DOT_DOWN, easing: EASE }),
          withTiming(0, { duration: DOT_REST }),
        );
    p.value = 0;
    p.value = withDelay(index * (reduceMotion ? FADE / 2 : DOT_STAGGER), withRepeat(pulse, -1));
    return () => cancelAnimation(p);
  }, [index, reduceMotion, p]);

  const animated = useAnimatedStyle(() => ({
    opacity: 0.3 + 0.7 * p.value,
    transform: [{ scale: reduceMotion ? 1 : 0.8 + 0.2 * p.value }],
  }));

  return <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, animated]} />;
}

/** Three pulsing dots. Decorative: give the busy state on the control that holds them. */
export function LoadingDots({ color, size = 8, style }: DotsProps) {
  const reduceMotion = useReducedMotion();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ flexDirection: 'row', alignItems: 'center', gap: size }, style]}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} index={i} color={color} size={size} reduceMotion={reduceMotion} />
      ))}
    </View>
  );
}

type DoseyLoaderProps = {
  /** `screen`: big Dosey with a shadow and dots. `inline`: a small Dosey for cards and rows. */
  variant?: 'screen' | 'inline';
  /** Read out by screen readers. */
  label?: string;
  style?: StyleProp<ViewStyle>;
};

export function DoseyLoader({ variant = 'screen', label = 'Loading', style }: DoseyLoaderProps) {
  const { colors, scheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const big = variant === 'screen';
  const size = big ? 124 : 52;
  const lift = big ? 8 : 3;
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    // Half of Dosey's calm bob each way, the same pace as on Today.
    t.value = withRepeat(withTiming(1, { duration: motion.bobCalm / 2, easing: EASE }), -1, true);
    return () => cancelAnimation(t);
  }, [reduceMotion, t]);

  const duck = useAnimatedStyle(() => ({
    transform: [{ translateY: -lift * t.value }, { rotate: `${-3 + 6 * t.value}deg` }],
  }));
  // The shadow shrinks and fades as Dosey rises.
  const shadow = useAnimatedStyle(() => ({
    opacity: 1 - 0.45 * t.value,
    transform: [{ scaleX: 1 - 0.25 * t.value }],
  }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[{ alignItems: 'center', gap: big ? 14 : 0 }, style]}>
      <View style={{ alignItems: 'center' }}>
        <Animated.View style={[{ width: size, height: size, transformOrigin: '50% 90%' }, reduceMotion ? null : duck]}>
          <Image source={DOSEY_PICTURES.happy} style={{ width: size, height: size }} resizeMode="contain" />
        </Animated.View>
        {big ? (
          <Animated.View
            style={[
              {
                width: size * 0.5,
                height: 10,
                marginTop: -7,
                borderRadius: size,
                backgroundColor: scheme === 'dark' ? 'rgba(0, 0, 0, 0.45)' : 'rgba(13, 27, 62, 0.18)',
              },
              reduceMotion ? null : shadow,
            ]}
          />
        ) : null}
      </View>
      {big ? <LoadingDots color={colors.primary} size={9} /> : null}
    </View>
  );
}
