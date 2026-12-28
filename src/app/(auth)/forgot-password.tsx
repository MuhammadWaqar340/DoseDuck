import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    if (!email.trim()) return setError('Enter your email.');
    setLoading(true);
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: Linking.createURL('auth-callback', { queryParams: { next: 'update-password' } }),
    });
    setLoading(false);
    if (e) return setError(e.message);
    // The email has a code to type in (works when it's read on a computer) and a link.
    router.push({ pathname: '/verify-code', params: { email: email.trim(), kind: 'reset' } });
  }

  return (
    <Screen edges={['bottom']}>
      <AppText variant="title" accessibilityRole="header">
        Reset password
      </AppText>
      <AppText muted>We&apos;ll email you a code to choose a new password.</AppText>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <ErrorText message={error} />
      <Button title="Send reset email" icon="mail" size="lg" onPress={onSubmit} loading={loading} />
    </Screen>
  );
}
