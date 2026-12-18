import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { supabase, supabaseUrl } from '@/lib/supabase';

type AuthState = {
  session: Session | null;
  isLoading: boolean;
};

const AuthContext = createContext<AuthState>({ session: null, isLoading: true });

/** Where supabase-js keeps the session on the phone (its default key). */
const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

/**
 * The session saved on the phone, even when its access token has expired. Offline,
 * supabase-js can't refresh an expired token, so it reports no session although the user
 * never signed out. Using the saved one keeps the app open on the offline cache; the
 * token is refreshed as soon as the phone is back online, and a refresh token the server
 * refuses still signs the user out (SIGNED_OUT).
 */
async function savedSession(): Promise<Session | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Session;
    return saved?.user?.id && saved.refresh_token ? saved : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let live = true;
    const apply = async (next: Session | null, event?: AuthChangeEvent) => {
      const resolved = next ?? (event === 'SIGNED_OUT' ? null : await savedSession());
      if (!live) return;
      setSession(resolved);
      setIsLoading(false);
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      apply(next, event);
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext value={{ session, isLoading }}>{children}</AuthContext>;
}

export function useAuth() {
  return use(AuthContext);
}
