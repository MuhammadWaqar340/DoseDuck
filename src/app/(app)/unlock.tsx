import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Banner, Button, Card, Divider, Icon, IconButton, type IconName } from '@/components/ui';
import { formatTrialEnd, hasFullAccess, isPurchased } from '@/lib/plan';
import {
  buyLifetime,
  loadPrice,
  PurchaseFailure,
  restorePurchase,
  storeAvailable,
} from '@/lib/purchase';
import { useData } from '@/providers/data-provider';
import { radius, spacing, useTheme } from '@/theme';
import { showDialog } from '@/lib/dialog';

const FEATURES: { icon: IconName; label: string }[] = [
  { icon: 'alarm', label: 'Reminders that wake your screen' },
  { icon: 'voice', label: 'Dosey’s voice in 5 languages' },
  { icon: 'flock', label: 'Family alerts for your flock' },
  { icon: 'history', label: 'History and streaks' },
];

function message(e: unknown): string {
  if (e instanceof PurchaseFailure) return e.message;
  return 'Something went wrong with Google Play. Please try again.';
}

/** The one-time unlock (design page S29). Opened from Settings and the trial banners. */
export default function Unlock() {
  const { colors } = useTheme();
  const { profile, refresh } = useData();
  const [price, setPrice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'buy' | 'restore' | null>(null);
  const owned = isPurchased(profile);
  const trialActive = hasFullAccess(profile) && !owned;

  useEffect(() => {
    if (!storeAvailable || owned) return;
    let cancelled = false;
    loadPrice().then((p) => {
      if (!cancelled) setPrice(p);
    });
    return () => {
      cancelled = true;
    };
  }, [owned]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function thankYou() {
    await refresh();
    close();
    showDialog('Thank you!', 'DoseDuck is yours for good. Dosey’s alarm, voice and family alerts are on.');
  }

  async function buy() {
    setBusy('buy');
    try {
      const outcome = await buyLifetime();
      if (outcome === 'unlocked') await thankYou();
      else if (outcome === 'pending') {
        showDialog(
          'Payment pending',
          'Google Play is still processing your payment. DoseDuck unlocks by itself once it goes through.',
        );
      }
    } catch (e) {
      showDialog('Purchase not finished', message(e));
    } finally {
      setBusy(null);
    }
  }

  async function restore() {
    setBusy('restore');
    try {
      const outcome = await restorePurchase();
      if (outcome === 'unlocked') await thankYou();
      else if (outcome === 'pending') {
        showDialog('Payment pending', 'Google Play is still processing your payment. Try again a little later.');
      } else {
        showDialog(
          'No purchase found',
          'This Google account hasn’t bought DoseDuck yet. If you paid with another Google account, switch to it in the Play Store and try again.',
        );
      }
    } catch (e) {
      showDialog('Couldn’t restore', message(e));
    } finally {
      setBusy(null);
    }
  }

  const footer = owned ? (
    <Button title="Done" size="lg" onPress={close} />
  ) : (
    <View style={{ gap: spacing.xs }}>
      <Button
        title={price ? `Unlock for life · ${price}` : 'Unlock for life'}
        icon="star"
        size="lg"
        disabled={!storeAvailable || busy != null}
        loading={busy === 'buy'}
        onPress={buy}
      />
      <Button
        title="Restore purchase"
        variant="ghost"
        size="sm"
        disabled={!storeAvailable || busy != null}
        loading={busy === 'restore'}
        onPress={restore}
      />
    </View>
  );

  return (
    <Screen edges={['top', 'bottom']} footer={footer}>
      <View style={{ alignItems: 'flex-start' }}>
        <IconButton icon="close" label="Close" onPress={close} />
      </View>

      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <Dosey mood="proud" size={120} />
        <AppText variant="title" center accessibilityRole="header">
          {owned ? 'Dosey is yours for good' : 'Keep Dosey for good'}
        </AppText>
        <AppText muted center>
          One payment. No subscription, no ads.
        </AppText>
      </View>

      <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
        {FEATURES.map((f, i) => (
          <View key={f.icon}>
            {i > 0 ? <Divider /> : null}
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: radius.md,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Icon name={f.icon} size={22} color={colors.primary} />
              </View>
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                {f.label}
              </AppText>
              <Icon name="check" size={22} color={colors.success} />
            </View>
          </View>
        ))}
      </Card>

      {owned ? (
        <Banner tone="success" icon="verified">
          Thank you! You own DoseDuck for life.
        </Banner>
      ) : profile ? (
        <Banner tone="accent" icon="star">
          {trialActive
            ? `Your free trial runs until ${formatTrialEnd(profile)}.`
            : `Your free trial ended on ${formatTrialEnd(profile)}. Your reminders still come as normal notifications.`}
        </Banner>
      ) : null}

      {!owned && !storeAvailable ? (
        <Banner tone="info" icon="info">
          {Platform.OS === 'android'
            ? 'Buying needs the newest DoseDuck app. Install the latest version, then come back here.'
            : 'Buying DoseDuck is only on Android for now.'}
        </Banner>
      ) : null}
    </Screen>
  );
}
