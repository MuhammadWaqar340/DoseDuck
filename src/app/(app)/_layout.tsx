import { Stack } from 'expo-router';

import { ReminderResponder } from '@/components/reminder-responder';
import { DataProvider } from '@/providers/data-provider';

export default function AppLayout() {
  return (
    <DataProvider>
      <ReminderResponder />
      <Stack screenOptions={{ headerShadowVisible: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="medicine/[id]" options={{ title: 'Medicine', presentation: 'modal' }} />
        <Stack.Screen
          name="reminder"
          options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen name="update-password" options={{ title: 'New password' }} />
      </Stack>
    </DataProvider>
  );
}
