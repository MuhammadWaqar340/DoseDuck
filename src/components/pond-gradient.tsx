import { useState } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';

let next = 0;

/**
 * The royal pond: a navy-to-royal-blue glow that fills its parent. Put it first
 * inside a view whose background is `colors.pond`, so the flat colour shows
 * until the gradient draws. The parent needs `overflow: 'hidden'` when it has
 * rounded corners.
 */
export function PondGradient() {
  const { colors } = useTheme();
  // Each instance needs its own gradient id, or two on screen would share one.
  const id = useGradientId();
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.pond} />
          <Stop offset="1" stopColor={colors.pond2} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

function useGradientId() {
  const [id] = useState(() => `pond${next++}`);
  return id;
}
