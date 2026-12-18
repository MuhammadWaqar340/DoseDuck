import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { loadAsync } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import symbols from 'expo-symbols/androidWeights/regular';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { configureNotifications } from '@/lib/reminders';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { fontFamily, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync();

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
  const ready = !isLoading && iconsReady;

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
    </Stack>
  );
}

export default function RootLayout() {
  const { scheme, colors } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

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
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}
