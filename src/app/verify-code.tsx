import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Dosey } from '@/components/dosey';
import { Screen } from '@/components/screen';
import { AppText, Button, ErrorText, Field } from '@/components/ui';
import { codeError, normalizeCode } from '@/lib/email-code';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';

/**
 * Typing the code from a DoseDuck email (reset password or confirm sign-up), for
 * people who read their email on a computer, where the link can't open the app.
 * It sits outside the (auth) and (app) groups, like auth-callback, so it stays put
 * while the new session switches groups and then sends the user on.
 */
export default function VerifyCode() {
  const { email = '', kind } = useLocalSearchParams<{ email?: string; kind?: string }>();
  const isReset = kind === 'reset';
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function onVerify() {
    setError(null);
    setNote(null);
    const token = normalizeCode(code);
    const problem = codeError(token);
    if (problem) return setError(problem);
    setLoading(true);
    const { error: e } = await supabase.auth.verifyOtp({
      email,
      token,
      type: isReset ? 'recovery' : 'email',
    });
    setLoading(false);
    if (e) {
      return setError(
        /expired|invalid/i.test(e.message)
          ? 'That code didn\u2019t work. It may have expired or been used already. Ask for a new one below.'
          : e.message,
      );
    }
    router.replace(isReset ? '/update-password' : '/');
  }

  async function onResend() {
    setError(null);
    setNote(null);
    setResending(true);
    const { error: e } = isReset
      ? await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: Linking.createURL('auth-callback', { queryParams: { next: 'update-password' } }),
        })
      : await supabase.auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: Linking.createURL('auth-callback') },
        });
    setResending(false);
    if (e) return setError(e.message);
    setCode('');
    setCooldown(60);
    setNote(`A new email is on its way to ${email}.`);
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ alignItems: 'center', gap: spacing.md, marginTop: spacing.lg }}>
        <Dosey mood="proud" size={120} />
        <AppText variant="title" center accessibilityRole="header">
          Check your email
        </AppText>
        <AppText muted center>
          {isReset
            ? `If an account exists for ${email}, we sent it a code. Type it here to choose a new password.`
            : `We sent a code to ${email}. Type it here to finish signing up.`}
        </AppText>
        <AppText variant="caption" muted center>
          Reading your email on this phone? You can tap the button in the email instead.
        </AppText>
      </View>
      <Field
        label="Code from the email"
        value={code}
        onChangeText={(t) => setCode(t.replace(/[^\d\s-]/g, ''))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={12}
        placeholder="123456"
        onSubmitEditing={onVerify}
      />
      <ErrorText message={error} />
      {note ? (
        <AppText muted center>
          {note}
        </AppText>
      ) : null}
      <Button title="Continue" icon="lock" size="lg" onPress={onVerify} loading={loading} />
      <Button
        title={cooldown > 0 ? `Send a new code (${cooldown}s)` : 'Send a new code'}
        variant="ghost"
        onPress={onResend}
        loading={resending}
        disabled={cooldown > 0 || !email}
      />
      <Button title="Back to sign in" variant="ghost" onPress={() => router.replace('/sign-in')} />
    </Screen>
  );
}
