import * as Linking from 'expo-linking';
import { useState } from 'react';

import { Screen } from '@/components/screen';
import { AppText, Banner, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function onSubmit() {
    setError(null);
    if (!email.trim()) return setError('Enter your email.');
    setLoading(true);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: Linking.createURL('auth-callback', { queryParams: { next: 'update-password' } }),
    });
    setLoading(false);
    if (e) return setError(e.message);
    setSent(true);
  }

  return (
    <Screen edges={['bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Reset password
      </AppText>
      {sent ? (
        <Banner tone="success" icon="mail" title="Check your email">
          If an account exists for {email.trim()}, a reset link is on its way. Open it on this phone.
        </Banner>
      ) : (
        <>
          <AppText muted>We&apos;ll email you a link to choose a new password.</AppText>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <ErrorText message={error} />
          <Button title="Send reset link" icon="mail" size="lg" onPress={onSubmit} loading={loading} />
        </>
      )}
    </Screen>
  );
}
