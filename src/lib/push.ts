import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * Family alerts reach a caregiver's phone as push notifications sent by the free
 * Expo push service. On Android that needs Firebase Cloud Messaging in the build
 * (google-services.json); without it this reports 'needs-setup' and the Flock
 * screen still shows missed doses whenever the app is opened.
 */
export type PushStatus = 'ok' | 'denied' | 'needs-setup' | 'unsupported';

const TOKEN_KEY = 'doseduck.pushToken';

export async function registerForFamilyAlerts(ask: boolean): Promise<PushStatus> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && ask) granted = (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return 'denied';

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  let token: string;
  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (e) {
    console.warn('No push token on this build', e);
    return 'needs-setup';
  }

  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
  });
  if (error) throw new Error(error.message);
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return 'ok';
}

/** At sign-out, so a shared phone stops getting the previous account's alerts. */
export async function unregisterFamilyAlerts(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token });
  await AsyncStorage.removeItem(TOKEN_KEY);
}
