import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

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
    // With email confirmation on, there is no session until the link is opened.
    if (!data.session) setSentTo(email.trim());
  }

  if (sentTo) {
    return (
      <Screen edges={['bottom']}>
        <View style={{ alignItems: 'center', gap: 12, marginTop: 24 }}>
          <Dosey mood="proud" />
          <AppText variant="heading">Check your email</AppText>
          <AppText muted style={{ textAlign: 'center' }}>
            We sent a confirmation link to {sentTo}. Open it on this phone to finish signing up.
          </AppText>
          <Button title="Back to sign in" variant="secondary" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <AppText variant="title">Create your account</AppText>
      <AppText muted>Your duck keeps your medicines safe and backed up.</AppText>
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
      <Button title="Create account" onPress={onSubmit} loading={loading} />
      <AppText variant="small" muted style={{ textAlign: 'center' }}>
        DoseDuck reminds and records. It does not give medical advice.
      </AppText>
    </Screen>
  );
}
