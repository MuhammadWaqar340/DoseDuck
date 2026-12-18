import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setLoading(true);
    const { error: e } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (e) {
      setError(
        e.message.toLowerCase().includes('not confirmed')
          ? 'Please confirm your email first. Check your inbox for the link from DoseDuck.'
          : e.message,
      );
    }
    // On success the root layout switches to the app automatically.
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl, marginBottom: spacing.sm }}>
        <Dosey mood="happy" size={140} />
        <AppText variant="display" center accessibilityRole="header">
          DoseDuck
        </AppText>
        <AppText variant="subtitle" muted center>
          Your medicine buddy that never forgets, so you don&apos;t have to.
        </AppText>
      </View>
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        placeholder="you@example.com"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        placeholder="Your password"
        onSubmitEditing={onSubmit}
      />
      <ErrorText message={error} />
      <Button title="Sign in" size="lg" onPress={onSubmit} loading={loading} />
      <Button title="Forgot your password?" variant="ghost" onPress={() => router.push('/forgot-password')} />
      <View style={{ alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm }}>
        <AppText variant="caption" muted>
          New here?
        </AppText>
        <Button title="Create an account" variant="secondary" onPress={() => router.push('/sign-up')} style={{ alignSelf: 'stretch' }} />
      </View>
    </Screen>
  );
}
