import { useEffect, useId, useState } from 'react';
import { View, type ViewStyle } from 'react-native';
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
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from 'react-native-svg';

import art from '@/theme/dosey-art.json';

const { colors: C, paths: P, eye: E, eyeLook: L, eyeDown: D, cheek: K, capsuleRotate: R } = art;

/**
 * Dosey's moods on the reminder screen. While a dose waits Dosey goes from
 * hopeful to sad to teary; Snooze makes Dosey sleepy and Taken happy.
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
  hopeful: 'looking hopefully at your pill',
  sad: 'sad that the dose is still waiting',
  teary: 'crying because the dose is still waiting',
  sleepy: 'going back to sleep',
  happy: 'flapping happily',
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

function Line({ d, w = 5, c = C.ink, opacity }: { d: string; w?: number; c?: string; opacity?: number }) {
  return (
    <Path d={d} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />
  );
}

const fill: ViewStyle = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 };

type Props = {
  mood: ReminderMood;
  /** Width of the round pond Dosey floats in. Dosey is 80% of it. */
  size?: number;
  /** The medicine's colour, on the pill half of Dosey's capsule wing. */
  pill?: string | null;
};

/**
 * Dosey floating in a little round pond, drawn from src/theme/dosey-art.json
 * like the rest of the app. Every movement runs on the UI thread and stops
 * when the phone asks for reduced motion.
 */
export function ReminderDosey({ mood, size = 216, pill }: Props) {
  const duck = Math.round(size * 0.8);
  const unit = duck / 200; // one view-box unit in pixels
  const clipId = `rdosey-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const still = useReducedMotion();

  const bob = useSharedValue(0); // -1..0, scaled per mood
  const rock = useSharedValue(0); // degrees
  const hop = useSharedValue(0); // pixels
  const flap = useSharedValue(0); // degrees
  const blink = useSharedValue(1); // eye scaleY
  const tear = useSharedValue(0); // 0..1 one drop falling
  const zz = useSharedValue(1); // opacity
  const wave = useSharedValue(0); // 0..1 one wave length
  const splash = useSharedValue(0); // 0..1 one splash

  const sad = mood === 'sad' || mood === 'teary';

  useEffect(() => {
    const all = [bob, rock, hop, flap, blink, tear, zz, wave, splash];
    all.forEach((v) => cancelAnimation(v));
    bob.value = 0;
    rock.value = 0;
    hop.value = 0;
    flap.value = 0;
    blink.value = 1;
    zz.value = 1;
    splash.value = 0;
    tear.value = still ? 0.35 : 0;
    if (still) return;

    const ease = Easing.inOut(Easing.sin);
    // Calm, then heavier and slower as Dosey gets sad, slowest when sleepy.
    const bobMs = mood === 'hopeful' ? 900 : mood === 'happy' ? 260 : mood === 'sleepy' ? 1800 : 1500;
    bob.value = withRepeat(withTiming(-1, { duration: bobMs, easing: ease }), -1, true);
    wave.value = withRepeat(withTiming(1, { duration: mood === 'sleepy' ? 5200 : 3200, easing: Easing.linear }), -1);

    if (mood === 'hopeful') {
      rock.value = withSequence(
        withTiming(-2, { duration: 900, easing: ease }),
        withRepeat(withTiming(2, { duration: 1800, easing: ease }), -1, true),
      );
      blink.value = withRepeat(
        withSequence(withDelay(3400, withTiming(0.1, { duration: 70 })), withTiming(1, { duration: 110 })),
        -1,
      );
    } else if (sad) {
      rock.value = withTiming(4, { duration: 1200, easing: ease }); // head droops forward
      if (mood === 'teary') {
        tear.value = withRepeat(
          withSequence(withTiming(1, { duration: 1500, easing: Easing.in(Easing.quad) }), withDelay(900, withTiming(0, { duration: 0 }))),
          -1,
        );
      }
    } else if (mood === 'sleepy') {
      rock.value = withTiming(5, { duration: 700, easing: ease });
      zz.value = withRepeat(withTiming(0.35, { duration: 900, easing: ease }), -1, true);
    } else if (mood === 'happy') {
      hop.value = withSequence(
        withTiming(-0.1 * size, { duration: 220, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
        withTiming(-0.05 * size, { duration: 180, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) }),
      );
      flap.value = withRepeat(
        withSequence(withTiming(24, { duration: 110, easing: ease }), withTiming(0, { duration: 110, easing: ease })),
        5,
      );
      splash.value = withDelay(420, withTiming(1, { duration: 750, easing: Easing.out(Easing.quad) }));
    }
    return () => all.forEach((v) => cancelAnimation(v));
  }, [mood, still, size, sad, bob, rock, hop, flap, blink, tear, zz, wave, splash]);

  const bobAmount = (mood === 'happy' ? 0.02 : mood === 'hopeful' ? 0.03 : 0.018) * duck;
  const sink = sad || mood === 'sleepy' ? 0.025 * duck : 0; // sad Dosey sits a little lower

  const duckStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: sink + bob.value * bobAmount + hop.value },
      { rotate: `${rock.value}deg` },
    ],
  }));
  const wingStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${flap.value}deg` }] }));
  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const tearStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tear.value, [0, 0.1, 0.8, 1], [0, 1, 1, 0]),
    transform: [{ translateY: tear.value * 26 * unit }],
  }));
  const zzStyle = useAnimatedStyle(() => ({ opacity: zz.value }));
  const waveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -wave.value * (size / 2) }] }));

  const offset = (size - duck) / 2;
  const waterTop = offset + 158 * unit;
  const rot = `rotate(${R.angle} ${R.cx} ${R.cy})`;
  const look = mood === 'hopeful' ? L : sad ? D : { dx: 0, dy: 0 };
  const openEye = mood === 'hopeful' || sad;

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
          { position: 'absolute', left: offset, top: offset, width: duck, height: duck, transformOrigin: [duck / 2, duck * 0.9, 0] },
          duckStyle,
        ]}>
        {/* Body and head */}
        <Svg width={duck} height={duck} viewBox="0 0 200 200" style={fill}>
          <Path d={P.body} fill={C.body} />
          <Path d={P.belly} fill={C.shade} opacity={0.55} />
          <Path d={P.tuft} fill={C.body} />
          <Path d={P.head} fill={C.body} />
          <Path d={P.beak} fill={C.beak} />
          <Line d={sad ? P.mouthSad : P.mouth} w={3} c={C.beakLine} />
          <Ellipse cx={K.cx} cy={K.cy} rx={K.rx} ry={K.ry} fill={C.cheek} opacity={K.opacity} />
        </Svg>

        {/* Eye, blinking around its own centre */}
        <Animated.View style={[fill, { transformOrigin: [E.cx * unit, E.cy * unit, 0] }, eyeStyle]}>
          <Svg width={duck} height={duck} viewBox="0 0 200 200">
            {openEye ? (
              <G>
                <Ellipse cx={E.cx + look.dx} cy={E.cy + look.dy} rx={E.rx} ry={E.ry} fill={C.ink} />
                <Circle cx={E.shineX + look.dx} cy={E.shineY + look.dy} r={E.shineR} fill="#FFFFFF" />
              </G>
            ) : (
              <Line d={mood === 'sleepy' ? P.eyeClosed : P.eyeHappy} />
            )}
            {sad ? (
              <G>
                <Path d={P.lidSad} fill={C.body} />
                <Line d={P.lidSadLine} w={3} />
                <Line d={P.browSad} w={4} />
              </G>
            ) : null}
            {mood === 'hopeful' ? <Line d={P.browHopeful} w={4} /> : null}
          </Svg>
        </Animated.View>

        {/* Capsule wing, flapping from the shoulder */}
        <Animated.View style={[fill, { transformOrigin: [118 * unit, 128 * unit, 0] }, wingStyle]}>
          <Svg width={duck} height={duck} viewBox="0 0 200 200">
            <Defs>
              <ClipPath id={clipId}>
                <Path d={P.capsule} />
              </ClipPath>
            </Defs>
            <G transform={rot}>
              <G clipPath={`url(#${clipId})`}>
                <Rect x={50} y={108} width={46} height={48} fill={C.capsuleLight} />
                <Rect x={96} y={108} width={50} height={48} fill={pill || C.beak} />
              </G>
              <Line d={P.capsuleShine} c="#FFFFFF" opacity={0.55} />
              <Path d={P.capsule} fill="none" stroke={C.ink} strokeOpacity={0.12} strokeWidth={2} />
            </G>
          </Svg>
        </Animated.View>

        {mood === 'teary' ? (
          <Animated.View style={[fill, tearStyle]} pointerEvents="none">
            <Svg width={duck} height={duck} viewBox="0 0 200 200">
              <Path d={P.tear} fill={C.sweat} />
            </Svg>
          </Animated.View>
        ) : null}

        {mood === 'sleepy' ? (
          <Animated.View style={[fill, zzStyle]} pointerEvents="none">
            <Svg width={duck} height={duck} viewBox="0 0 200 200">
              <Line d={P.zBig} w={4} c="#FFFFFF" />
              <Line d={P.zSmall} w={3.5} c="#FFFFFF" />
            </Svg>
          </Animated.View>
        ) : null}
      </Animated.View>

      {/* Water in front of Dosey's tummy, drifting slowly */}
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
