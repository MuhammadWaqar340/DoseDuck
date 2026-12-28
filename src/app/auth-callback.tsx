import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { AppText, Button, DoseyLoader } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { spacing, useTheme } from '@/theme';

/**
 * Opened from the links in Supabase emails (confirm sign-up, reset password).
 * The link carries a one-time `code` that we swap for a session (PKCE flow).
 */
export default function AuthCallback() {
  const { code, next, error_description } = useLocalSearchParams<{
    code?: string;
    next?: string;
    error_description?: string;
  }>();
  const { colors } = useTheme();
  const [exchangeError, setError] = useState<string | null>(null);
  const error =
    exchangeError ??
    error_description ??
    (code ? null : 'This link is missing its sign-in code.');

  useEffect(() => {
    if (!code) return;
    supabase.auth.exchangeCodeForSession(code).then(({ error: e }) => {
      if (e) {
        setError(e.message);
        return;
      }
      router.replace(next === 'update-password' ? '/update-password' : '/');
    });
  }, [code, next, error_description]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: spacing.xl,
        gap: spacing.lg,
        backgroundColor: colors.background,
      }}>
      {error ? (
        <>
          <Dosey mood="concerned" size={120} animate={false} />
          <AppText variant="title" center>
            That link didn&apos;t work
          </AppText>
          <AppText muted center>
            {error}
          </AppText>
          <Button title="Back to sign in" onPress={() => router.replace('/sign-in')} />
        </>
      ) : (
        <>
          <DoseyLoader label="Signing you in" />
          <View style={{ alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="bodyStrong" center>
              Signing you in
            </AppText>
            <AppText variant="caption" muted center>
              This only takes a moment
            </AppText>
          </View>
        </>
      )}
    </View>
  );
}
