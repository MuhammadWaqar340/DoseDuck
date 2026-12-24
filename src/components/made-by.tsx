import Constants from 'expo-constants';
import { Image, Linking, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui';
import { COMPANY_NAME, COMPANY_URL } from '@/lib/site';
import { spacing, useTheme } from '@/theme';

const MARK = {
  light: require('../../assets/images/wackispace/wackispace-mark-light.png'),
  dark: require('../../assets/images/wackispace/wackispace-mark-dark.png'),
};

/**
 * "Made by WackiSpace" with the company's mark, a wackispace.com link and the app version,
 * at the foot of Settings. The whole block opens the website.
 */
export function MadeBy() {
  const { scheme } = useTheme();
  const version = Constants.expoConfig?.version;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Made by ${COMPANY_NAME}. Opens ${COMPANY_URL.replace('https://', '')}`}
      onPress={() => Linking.openURL(COMPANY_URL).catch(() => {})}
      style={({ pressed }) => ({ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, opacity: pressed ? 0.6 : 1 })}>
      <Image source={MARK[scheme]} style={{ width: 44, height: 44 }} accessible={false} />
      <View style={{ alignItems: 'center' }}>
        <AppText variant="label">Made by {COMPANY_NAME}</AppText>
        <AppText variant="caption" color="primary" style={{ textDecorationLine: 'underline' }}>
          {COMPANY_URL.replace('https://', '')}
        </AppText>
        {version ? (
          <AppText variant="caption" muted>
            DoseDuck {version}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}
