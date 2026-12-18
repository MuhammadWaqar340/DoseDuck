import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { fontFamily, radius, useTheme } from '@/theme';

/**
 * A round initial for someone in the flock. Teal for people looking after you,
 * yellow for people you look after, so the two lists read apart at a glance.
 */
export function FlockAvatar({ name, tone, size = 42 }: { name: string; tone: 'caregiver' | 'patient'; size?: number }) {
  const { colors } = useTheme();
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  const caregiver = tone === 'caregiver';
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.full,
        backgroundColor: caregiver ? colors.primarySoft : colors.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants">
      <AppText
        style={{
          fontFamily,
          fontWeight: '800',
          fontSize: Math.round(size * 0.4),
          lineHeight: Math.round(size * 0.5),
          color: caregiver ? colors.onPrimarySoft : colors.onAccentSoft,
        }}>
        {initial}
      </AppText>
    </View>
  );
}
