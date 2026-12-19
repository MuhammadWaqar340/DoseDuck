import { View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText } from '@/components/ui';
import { POLICY_INTRO, POLICY_SECTIONS, POLICY_UPDATED, type PolicyBlock } from '@/lib/privacy-policy';
import { spacing } from '@/theme';

/** The privacy policy, opened from Settings. Same text as the public web page. */
export default function PrivacyPolicy() {
  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="caption" muted>
          Last updated {POLICY_UPDATED}
        </AppText>
        <AppText selectable>{POLICY_INTRO}</AppText>
      </View>
      {POLICY_SECTIONS.map((section) => (
        <View key={section.id} style={{ gap: spacing.sm }}>
          <AppText variant="subtitle" accessibilityRole="header">
            {section.heading}
          </AppText>
          {section.blocks.map((block, i) => (
            <Block key={i} block={block} />
          ))}
        </View>
      ))}
    </Screen>
  );
}

function Block({ block }: { block: PolicyBlock }) {
  if (typeof block === 'string') return <AppText selectable>{block}</AppText>;
  return (
    <View style={{ gap: spacing.sm }}>
      {block.map((item, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm }}>
          <AppText muted importantForAccessibility="no" accessible={false}>
            {'\u2022'}
          </AppText>
          <AppText selectable style={{ flex: 1 }}>
            {item}
          </AppText>
        </View>
      ))}
    </View>
  );
}
