import { Link } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/use-theme';

export default function SignIn() {
  const theme = useTheme();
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
      <View style={{ alignItems: 'center', gap: 8, marginTop: 24 }}>
        <Dosey mood="happy" size={150} />
        <AppText variant="title">DoseDuck</AppText>
        <AppText muted style={{ textAlign: 'center' }}>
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
      <Button title="Sign in" onPress={onSubmit} loading={loading} />
      <Link href="/forgot-password" style={{ color: theme.textSecondary, textAlign: 'center', padding: 8 }}>
        Forgot your password?
      </Link>
      <Link href="/sign-up" style={{ color: theme.text, textAlign: 'center', padding: 8, fontWeight: '700' }}>
        New here? Create an account
      </Link>
    </Screen>
  );
}
