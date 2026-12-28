import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    if (!email.trim()) return setError('Enter your email.');
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    setLoading(true);
    const { data, error: e } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() || null },
        emailRedirectTo: Linking.createURL('auth-callback'),
      },
    });
    setLoading(false);
    if (e) return setError(e.message);
    // With email confirmation on, there is no session until the code is typed or the link opened.
    if (!data.session) router.replace({ pathname: '/verify-code', params: { email: email.trim(), kind: 'signup' } });
  }

  return (
    <Screen edges={['bottom']}>
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title" accessibilityRole="header">
          Create your account
        </AppText>
        <AppText muted>Your duck keeps your medicines safe and backed up.</AppText>
      </View>
      <Field label="Your name (optional)" value={name} onChangeText={setName} placeholder="Ayesha" />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        placeholder="you@example.com"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters"
      />
      <ErrorText message={error} />
      <Button title="Create account" size="lg" onPress={onSubmit} loading={loading} />
      <AppText variant="caption" muted center>
        DoseDuck reminds and records. It does not give medical advice.
      </AppText>
    </Screen>
  );
}
