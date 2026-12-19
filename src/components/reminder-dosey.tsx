import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { DOSEY_PICTURES } from '@/components/dosey';
import art from '@/theme/dosey-art.json';

const { paths: P } = art;
const TEAR_BLUE = '#7FD3E6';

/**
 * Dosey's moods on the reminder screen. While a dose waits Dosey goes from
 * waiting hopefully to sad to teary; Snooze settles back to waiting and Taken
 * makes Dosey happy.
 * The lock-screen alarm (modules/dosey-alarm DuckView.kt) uses the same moods and times.
 */
export type ReminderMood = 'hopeful' | 'sad' | 'teary' | 'sleepy' | 'happy';

/** Minutes after the dose time when Dosey turns sad, then teary. */
export const SAD_AFTER_MIN = 1;
export const TEARY_AFTER_MIN = 5;

/** How long the happy flap and the sleepy yawn play before the screen moves on. */
export const HAPPY_MS = 1300;
export const SLEEPY_MS = 900;

const LABEL: Record<ReminderMood, string> = {
  hopeful: 'waiting hopefully for your dose',
  sad: 'sad that the dose is still waiting',
  teary: 'crying because the dose is still waiting',
  sleepy: 'settling back to wait',
  happy: 'bouncing happily',
};

function waitingMood(scheduledFor: Date, now: number): ReminderMood {
  const minutes = (now - scheduledFor.getTime()) / 60_000;
  if (minutes >= TEARY_AFTER_MIN) return 'teary';
  if (minutes >= SAD_AFTER_MIN) return 'sad';
  return 'hopeful';
}

/**
 * Dosey's mood while the dose at `scheduledFor` is untaken. Wakes only when
 * the mood is due to change, so nothing ticks in between.
 */
export function useWaitingMood(scheduledFor: Date): ReminderMood {
  const at = scheduledFor.getTime();
  const [mood, setMood] = useState<ReminderMood>(() => waitingMood(new Date(at), Date.now()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const now = Date.now();
      setMood(waitingMood(new Date(at), now));
      const next = [SAD_AFTER_MIN, TEARY_AFTER_MIN]
        .map((m) => at + m * 60_000)
        .find((t) => t > now);
      if (next != null) timer = setTimeout(tick, next - now + 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, [at]);

  return mood;
}

/** Which picture shows each mood: Snooze settles back to waiting. */
const PICTURE: Record<ReminderMood, keyof typeof DOSEY_PICTURES> = {
  hopeful: 'waiting',
  sad: 'sad',
  teary: 'sad',
  sleepy: 'waiting',
  happy: 'happy',
};

/** Where the tear starts on the sad picture, as parts of its size, and how far it rolls. */
const TEAR = { x: 0.3, y: 0.4, fall: 0.08 };

type Props = {
  mood: ReminderMood;
  /** Width of the round pond Dosey sits in. Dosey is 84% of it. */
  size?: number;
};

/**
 * Dosey in a little round pond, from the happy, sad and waiting pictures in
 * assets/images/dosey. Every movement runs on the UI thread and stops when
 * the phone asks for reduced motion.
 */
export function ReminderDosey({ mood, size = 216 }: Props) {
  const duck = Math.round(size * 0.84);
  const still = useReducedMotion();

  const bob = useSharedValue(0); // -1..0, scaled per mood
  const rock = useSharedValue(0); // degrees
  const hop = useSharedValue(0); // pixels
  const squash = useSharedValue(1); // scale, for the happy bounce
  const tear = useSharedValue(0); // 0..1 one drop falling
  const wave = useSharedValue(0); // 0..1 one wave length
  const splash = useSharedValue(0); // 0..1 one splash

  const sad = mood === 'sad' || mood === 'teary';

  useEffect(() => {
    const all = [bob, rock, hop, squash, tear, wave, splash];
    all.forEach((v) => cancelAnimation(v));
    bob.value = 0;
    rock.value = 0;
    hop.value = 0;
    squash.value = 1;
    splash.value = 0;
    tear.value = still ? 0.35 : 0;
    if (still) return;

    const ease = Easing.inOut(Easing.sin);
    // Calm, then heavier and slower as Dosey gets sad, slowest after Snooze.
    const bobMs = mood === 'hopeful' ? 900 : mood === 'happy' ? 260 : mood === 'sleepy' ? 1800 : 1500;
    bob.value = withRepeat(withTiming(-1, { duration: bobMs, easing: ease }), -1, true);
    wave.value = withRepeat(withTiming(1, { duration: mood === 'sleepy' ? 5200 : 3200, easing: Easing.linear }), -1);

    if (mood === 'hopeful') {
      rock.value = withSequence(
        withTiming(-2, { duration: 900, easing: ease }),
        withRepeat(withTiming(2, { duration: 1800, easing: ease }), -1, true),
      );
    } else if (sad) {
      rock.value = withTiming(-3, { duration: 1200, easing: ease }); // Dosey slumps a little
      if (mood === 'teary') {
        tear.value = withRepeat(
          withSequence(withTiming(1, { duration: 1500, easing: Easing.in(Easing.quad) }), withDelay(900, withTiming(0, { duration: 0 }))),
          -1,
        );
      }
    } else if (mood === 'sleepy') {
      rock.value = withTiming(3, { duration: 700, easing: ease });
    } else if (mood === 'happy') {
      hop.value = withSequence(
        withTiming(-0.1 * size, { duration: 220, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
        withTiming(-0.05 * size, { duration: 180, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }),
      );
      // A little squash as Dosey lands each hop.
      squash.value = withSequence(
        withDelay(470, withTiming(0.94, { duration: 70 })),
        withTiming(1, { duration: 120 }),
        withDelay(250, withTiming(0.96, { duration: 60 })),
        withTiming(1, { duration: 110 }),
      );
      splash.value = withDelay(420, withTiming(1, { duration: 750, easing: Easing.out(Easing.quad) }));
    }
    return () => all.forEach((v) => cancelAnimation(v));
  }, [mood, still, size, sad, bob, rock, hop, squash, tear, wave, splash]);

  const bobAmount = (mood === 'happy' ? 0.02 : mood === 'hopeful' ? 0.03 : 0.018) * duck;
  const sink = sad || mood === 'sleepy' ? 0.02 * duck : 0; // sad Dosey sits a little lower

  const duckStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: sink + bob.value * bobAmount + hop.value },
      { rotate: `${rock.value}deg` },
      { scaleY: squash.value },
    ],
  }));
  const tearStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tear.value, [0, 0.1, 0.8, 1], [0, 1, 1, 0]),
    transform: [{ translateY: tear.value * TEAR.fall * duck }],
  }));
  const waveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -wave.value * (size / 2) }] }));

  const offset = (size - duck) / 2;
  const waterTop = size * 0.86;
  const tearSize = Math.max(8, Math.round(duck * 0.07));

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: 'rgba(255,255,255,0.10)',
        overflow: 'hidden',
      }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Dosey the duck, ${LABEL[mood]}`}>
      <Animated.View
        style={[
          { position: 'absolute', left: offset, top: offset, width: duck, height: duck, transformOrigin: [duck / 2, duck * 0.95, 0] },
          duckStyle,
        ]}>
        <Image source={DOSEY_PICTURES[PICTURE[mood]]} style={{ width: duck, height: duck }} resizeMode="contain" />

        {mood === 'teary' ? (
          <Animated.View
            pointerEvents="none"
            style={[
              { position: 'absolute', left: TEAR.x * duck - tearSize / 2, top: TEAR.y * duck, width: tearSize, height: tearSize * 1.4 },
              tearStyle,
            ]}>
            <Svg width={tearSize} height={tearSize * 1.4} viewBox="-6 -8 12 16">
              <Path d={P.drop} fill={TEAR_BLUE} />
            </Svg>
          </Animated.View>
        ) : null}
      </Animated.View>

      {/* Water at Dosey's feet, drifting slowly */}
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', left: 0, top: waterTop, width: size * 2, height: size - waterTop }, waveStyle]}>
        <Svg width={size * 2} height={size - waterTop} viewBox="0 0 400 40" preserveAspectRatio="none">
          <Path d={P.wave} fill="#FFFFFF" opacity={0.16} />
        </Svg>
      </Animated.View>

      {mood === 'happy'
        ? SPLASH.map((s, i) => (
            <Droplet key={i} progress={splash} x={size / 2 + s.dx * size} y={waterTop} rise={s.rise * size} dir={Math.sign(s.dx)} />
          ))
        : null}
    </View>
  );
}

/** Where each splash drop flies: sideways offset and height, as parts of the pond's size. */
const SPLASH = [
  { dx: -0.36, rise: 0.16 },
  { dx: -0.26, rise: 0.24 },
  { dx: 0.24, rise: 0.22 },
  { dx: 0.34, rise: 0.14 },
];

type DropletProps = { progress: SharedValue<number>; x: number; y: number; rise: number; dir: number };

function Droplet({ progress, x, y, rise, dir }: DropletProps) {
  const style = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: t === 0 ? 0 : interpolate(t, [0, 0.15, 0.75, 1], [0, 1, 1, 0]),
      // Up and back down in an arc.
      transform: [{ translateY: -4 * rise * t * (1 - t) }, { translateX: dir * 6 * t }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 6, top: y - 8, width: 12, height: 16 }, style]}>
      <Svg width={12} height={16} viewBox="-6 -8 12 16">
        <Path d={P.drop} fill="#FFFFFF" opacity={0.85} />
      </Svg>
    </Animated.View>
  );
}
