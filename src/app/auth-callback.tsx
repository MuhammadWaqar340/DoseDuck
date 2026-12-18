import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';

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
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
      {error ? (
        <>
          <AppText variant="heading">That link didn&apos;t work</AppText>
          <AppText muted style={{ textAlign: 'center' }}>
            {error}
          </AppText>
          <Button title="Back to sign in" onPress={() => router.replace('/sign-in')} />
        </>
      ) : (
        <ActivityIndicator size="large" />
      )}
    </View>
  );
}
