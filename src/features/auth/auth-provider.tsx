import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { goOfflineBeforeSignOut } from '@/features/driver/location-task';
import { unregisterPushToken } from '@/features/notifications/push';
import { supabase } from '@/lib/supabase';
import type { Profile, ProfilePrivate } from '@/types/database';

export type MyProfile = Profile & Pick<ProfilePrivate, 'phone' | 'locale' | 'consent_at'> & {
  email: string | null;
};

type AuthContextValue = {
  session: Session | null;
  profile: MyProfile | null;
  /** True until the stored session (and, if signed in, the profile) has loaded. */
  isLoading: boolean;
  profileError: Error | null;
  refreshProfile: () => Promise<unknown>;
  /**
   * `accountDeleted`: the server already removed everything, so skip going
   * offline and removing the push token (going offline would write the
   * driver settings back).
   */
  signOut: (options?: { accountDeleted?: boolean }) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const myProfileKey = (userId: string | undefined) => ['my-profile', userId] as const;

async function fetchMyProfile(session: Session): Promise<MyProfile> {
  const userId = session.user.id;
  const [publicPart, privatePart] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase.from('profile_private').select('phone, locale, consent_at').eq('id', userId).single(),
  ]);
  if (publicPart.error) throw publicPart.error;
  if (privatePart.error) throw privatePart.error;
  return { ...publicPart.data, ...privatePart.data, email: session.user.email ?? null };
}

export function isProfileComplete(profile: MyProfile | null): boolean {
  return !!profile && profile.full_name.trim() !== '' && !!profile.phone && !!profile.consent_at;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoaded(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setSessionLoaded(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const profileQuery = useQuery({
    queryKey: myProfileKey(userId),
    queryFn: () => fetchMyProfile(session!),
    enabled: !!session,
  });

  const value: AuthContextValue = {
    session,
    profile: profileQuery.data ?? null,
    isLoading: !sessionLoaded || (!!session && profileQuery.isPending),
    profileError: profileQuery.error,
    refreshProfile: () => profileQuery.refetch(),
    signOut: async (options) => {
      if (!options?.accountDeleted) {
        // While still signed in: stop sharing the position, go offline, and stop
        // this phone getting the driver's notifications.
        await goOfflineBeforeSignOut().catch((error: unknown) => console.warn('Going offline failed', error));
        await unregisterPushToken().catch((error: unknown) => console.warn('Push token removal failed', error));
      }
      await supabase.auth.signOut();
      queryClient.clear();
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
