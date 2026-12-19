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
        <Stack.Screen
          name="thanks"
          options={{
            headerShown: false,
            presentation: 'fullScreenModal',
            animation: 'fade',
            contentStyle: { backgroundColor: colors.pond },
          }}
        />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="pond" options={{ title: 'Dosey\u2019s pond' }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="unlock" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="update-password" options={{ title: 'New password' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy policy' }} />
      </Stack>
    </DataProvider>
  );
}
