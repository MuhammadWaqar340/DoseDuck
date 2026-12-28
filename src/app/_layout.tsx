import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { loadAsync } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import symbols from 'expo-symbols/androidWeights/regular';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { DialogHost } from '@/components/ui/dialog';
import { configureNotifications } from '@/lib/reminders';
import { loadVoiceStyle } from '@/lib/voice-style';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { fontFamily, loadThemePreference, useTheme, useThemePreferenceReady } from '@/theme';

SplashScreen.preventAutoHideAsync();
loadThemePreference();
loadVoiceStyle();

/** Android draws icons from the Material Symbols font: load it before the first screen. */
function useIconFont() {
  const [ready, setReady] = useState(Platform.OS === 'ios');
  useEffect(() => {
    if (Platform.OS === 'ios') return;
    loadAsync({ [symbols.name]: symbols.font })
      .catch((e) => console.warn('Icon font failed to load', e))
      .finally(() => setReady(true));
  }, []);
  return ready;
}

function RootNavigator() {
  const { session, isLoading } = useAuth();
  const iconsReady = useIconFont();
  // Wait for the saved light/dark choice so the first screen has the right colours.
  const themeReady = useThemePreferenceReady();
  const ready = !isLoading && iconsReady && themeReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="verify-code" />
    </Stack>
  );
}

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

  // The window behind every screen: stops a flash of the other theme during
  // screen changes and when the keyboard opens.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  useEffect(() => {
    configureNotifications().catch((e) => console.warn('Notification setup failed', e));
  }, []);

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.background,
          text: colors.text,
          border: colors.border,
          notification: colors.accent,
        },
        fonts: {
          regular: { fontFamily, fontWeight: '500' },
          medium: { fontFamily, fontWeight: '600' },
          bold: { fontFamily, fontWeight: '700' },
          heavy: { fontFamily, fontWeight: '800' },
        },
      }}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
      {/* DoseDuck's own confirm boxes and alerts (see src/lib/dialog.ts). */}
      <DialogHost />
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
