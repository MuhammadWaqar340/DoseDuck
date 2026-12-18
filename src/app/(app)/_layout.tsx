import { Stack } from 'expo-router';

import { ReminderResponder } from '@/components/reminder-responder';
import { DataProvider } from '@/providers/data-provider';
import { fontFamily, useTheme } from '@/theme';

export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <DataProvider>
      <ReminderResponder />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily, fontWeight: '800', fontSize: 19 },
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicine/[id]" options={{ title: 'Medicine', presentation: 'modal' }} />
        <Stack.Screen
          name="reminder"
          options={{
            headerShown: false,
            presentation: 'fullScreenModal',
            gestureEnabled: false,
            contentStyle: { backgroundColor: colors.pond },
          }}
        />
        <Stack.Screen name="flock/[id]" options={{ title: 'Family member' }} />
        <Stack.Screen name="flock/join" options={{ title: 'Join a flock' }} />
        <Stack.Screen name="unlock" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="update-password" options={{ title: 'New password' }} />
      </Stack>
    </DataProvider>
  );
}
