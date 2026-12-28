import { router } from 'expo-router';
import { useState } from 'react';

import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { showDialog } from '@/lib/dialog';

export default function UpdatePassword() {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit() {
    setError(null);
    if (password.length < 8) return setError('Use at least 8 characters.');
    setLoading(true);
    const { error: e } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (e) return setError(e.message);
    // From Settings: go back there. From a reset link: open the app.
    if (router.canGoBack()) {
      router.back();
      showDialog('Password changed', 'Use your new password next time you sign in.');
    } else {
      router.replace('/');
    }
  }

  return (
    <Screen edges={['bottom']}>
      <AppText muted>Choose a new password for your DoseDuck account.</AppText>
      <Field
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        hint="At least 8 characters"
      />
      <ErrorText message={error} />
      <Button title="Save password" icon="lock" size="lg" onPress={onSubmit} loading={loading} />
    </Screen>
  );
}
