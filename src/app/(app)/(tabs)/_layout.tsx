import { Tabs } from 'expo-router/tabs';
import { View } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { fontFamily, radius, useTheme } from '@/theme';

function TabIcon({ name, focused, color }: { name: IconName; focused: boolean; color: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: 56,
        height: 28,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: focused ? colors.primarySoft : 'transparent',
      }}>
      <Icon name={name} size={22} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const { colors, shadows } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        // The bar floats over the page on a soft upward shadow instead of a hard line.
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          elevation: 0,
          boxShadow: shadows.bar,
        },
        tabBarLabelStyle: { fontFamily, fontWeight: '700', fontSize: 12.5, marginTop: 2 },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ focused, color }) => <TabIcon name="today" focused={focused} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="medicines"
        options={{
          title: 'Medicines',
          tabBarIcon: ({ focused, color }) => <TabIcon name="medicines" focused={focused} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="flock"
        options={{
          title: 'Flock',
          tabBarIcon: ({ focused, color }) => <TabIcon name="flock" focused={focused} color={String(color)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused, color }) => <TabIcon name="settings" focused={focused} color={String(color)} />,
        }}
      />
    </Tabs>
  );
}
