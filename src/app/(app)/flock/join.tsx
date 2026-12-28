import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Banner, Button, Field } from '@/components/ui';
import { JOIN_MESSAGES, joinFlock } from '@/lib/flock';
import { useData } from '@/providers/data-provider';
import { spacing } from '@/theme';
import { showDialog } from '@/lib/dialog';

/** The caregiver side of an invite: enter the code a family member sent. */
export default function JoinFlock() {
  const { refresh, enableFamilyAlerts } = useData();
  const [code, setCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const result = await joinFlock(code, nickname.trim() || null);
      if (result !== 'joined') {
        setError(JOIN_MESSAGES[result]);
        return;
      }
      await refresh();
      const status = await enableFamilyAlerts();
      router.back();
      showDialog(
        'You’re in the flock',
        status === 'ok'
          ? 'You’ll get an alert on this phone if a dose is missed.'
          : 'You can see their missed doses in Flock. Alerts on this phone aren’t working yet, see the note there.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      edges={['bottom']}
      footer={<Button title="Join" size="lg" disabled={code.length !== 6} loading={busy} onPress={join} />}>
      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <Dosey mood="happy" size={96} animate={false} />
        <AppText variant="headline" center accessibilityRole="header">
          Look after someone
        </AppText>
        <AppText muted center>
          Ask them for the 6-letter code from their Flock tab.
        </AppText>
      </View>

      <Field
        label="Invite code"
        value={code}
        onChangeText={(t) => {
          setError(null);
          setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, ''));
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={6}
        placeholder="K7Q2MX"
        error={error}
        style={{ fontWeight: '800', fontSize: 22, letterSpacing: 4 }}
      />
      <Field
        label="What do you call them? (optional)"
        value={nickname}
        onChangeText={setNickname}
        maxLength={40}
        placeholder="Ammi"
        returnKeyType="done"
      />
      <Banner tone="info">You’ll get a notification if they miss a dose. They choose what else you can see.</Banner>
    </Screen>
  );
}
