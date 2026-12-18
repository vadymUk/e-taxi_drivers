import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { myProfileKey, useAuth } from '@/features/auth/auth-provider';
import {
  isDriverTrackingStarted,
  startDriverTracking,
  stopDriverTracking,
} from '@/features/driver/location-task';
import { supabase } from '@/lib/supabase';
import type { DriverSettings, Vehicle } from '@/types/database';

export const RADIUS_OPTIONS = [30, 75, 150, 300] as const;
export const DEFAULT_RADIUS_KM = 30;

const vehicleKey = (userId: string | undefined) => ['my-vehicle', userId] as const;
const settingsKey = (userId: string | undefined) => ['driver-settings', userId] as const;
const trackingKey = ['driver-tracking'] as const;

// ---------------------------------------------------------------------------
// Vehicle
// ---------------------------------------------------------------------------

/** The driver's active car (one per driver in the app), or null. */
export function useMyVehicle() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: vehicleKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Vehicle | null> => {
      const { data, error } = await supabase
        .from('vehicles')
        .select('*')
        .eq('driver_id', userId!)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export type VehicleInput = Pick<
  Vehicle,
  'make' | 'model' | 'color' | 'plate' | 'year' | 'seats' | 'class' | 'has_child_seat' | 'pets_allowed'
>;

/**
 * Saves the car, then makes the person a driver (become_driver) unless they
 * already are one. A suspended driver can still edit the car but stays suspended.
 */
export function useSaveVehicle() {
  const { session, profile } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async ({ id, input }: { id: string | null; input: VehicleInput }) => {
      if (!userId) throw new Error('not_authenticated');
      const saved = id
        ? await supabase.from('vehicles').update(input).eq('id', id).select('*').single()
        : await supabase.from('vehicles').insert({ ...input, driver_id: userId }).select('*').single();
      if (saved.error) throw saved.error;

      const status = profile?.driver_status;
      if (status !== 'approved' && status !== 'suspended') {
        const { error } = await supabase.rpc('become_driver');
        if (error) throw error;
      }
      return saved.data;
    },
    onSuccess: (vehicle) => {
      queryClient.setQueryData(vehicleKey(userId), vehicle);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: myProfileKey(userId) }),
  });
}

// ---------------------------------------------------------------------------
// Online switch and radius
// ---------------------------------------------------------------------------

export function useDriverSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: settingsKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Pick<DriverSettings, 'is_online' | 'radius_km'>> => {
      const { data, error } = await supabase
        .from('driver_settings')
        .select('is_online, radius_km')
        .eq('driver_id', userId!)
        .maybeSingle();
      if (error) throw error;
      // No row yet: the driver has never been online.
      return data ?? { is_online: false, radius_km: DEFAULT_RADIUS_KM };
    },
  });
}

async function setOnlineOnServer(online: boolean, radiusKm?: number) {
  const { data, error } = await supabase.rpc('set_driver_online', {
    p_online: online,
    ...(radiusKm != null ? { p_radius_km: radiusKm } : {}),
  });
  if (error) throw error;
  return data;
}

/**
 * Going online first starts the location updates (asking for the permission),
 * then tells the server. Going offline stops the updates first, so a late
 * update cannot bring back the position the server has just forgotten.
 */
export function useSetOnline() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async ({ online, radiusKm }: { online: boolean; radiusKm?: number }) => {
      if (online) {
        const started = await startDriverTracking({ prompt: true });
        if (started === 'services_off') throw new Error('location_off');
        if (started !== 'started') throw new Error('location_denied');
        try {
          return await setOnlineOnServer(true, radiusKm);
        } catch (e) {
          await stopDriverTracking();
          throw e;
        }
      }
      await stopDriverTracking();
      return setOnlineOnServer(false, radiusKm);
    },
    onSuccess: (row) => {
      queryClient.setQueryData(settingsKey(userId), { is_online: row.is_online, radius_km: row.radius_km });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: trackingKey }),
  });
}

// ---------------------------------------------------------------------------
// Location permission and whether the updates are running
// ---------------------------------------------------------------------------

export type TrackingState = {
  started: boolean;
  servicesEnabled: boolean;
  foreground: Location.LocationPermissionResponse;
  /** iOS only: "Always", so iOS can resume the updates after it closed the app. */
  background: Location.LocationPermissionResponse | null;
};

export function useTrackingState() {
  return useQuery({
    queryKey: trackingKey,
    enabled: Platform.OS !== 'web',
    staleTime: 0,
    queryFn: async (): Promise<TrackingState> => {
      const [started, servicesEnabled, foreground, background] = await Promise.all([
        isDriverTrackingStarted(),
        Location.hasServicesEnabledAsync(),
        Location.getForegroundPermissionsAsync(),
        Platform.OS === 'ios' ? Location.getBackgroundPermissionsAsync() : Promise.resolve(null),
      ]);
      return { started, servicesEnabled, foreground, background };
    },
  });
}

export function useRequestAlwaysPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => Location.requestBackgroundPermissionsAsync(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: trackingKey }),
  });
}

function useAppActive() {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  return active;
}

/**
 * Keeps the location updates in step with the server's "online" flag: after a
 * restart they resume (only while the app is open: Android starts its
 * foreground service only then), and they stop when the driver is offline.
 * A driver who is no longer approved (suspended) is taken offline.
 */
export function useDriverTrackingSync() {
  const { profile } = useAuth();
  const settings = useDriverSettings();
  const setOnline = useSetOnline();
  const queryClient = useQueryClient();
  const appActive = useAppActive();

  const isOnline = settings.data?.is_online;
  const driverStatus = profile?.driver_status;
  const { mutate } = setOnline;

  useEffect(() => {
    if (!appActive || isOnline === undefined || !driverStatus) return;
    if (isOnline && driverStatus !== 'approved') {
      mutate({ online: false });
      return;
    }
    const sync = isOnline ? startDriverTracking({ prompt: false }) : stopDriverTracking();
    sync
      .catch((e: unknown) => console.warn('[driver-location] sync failed', e))
      .finally(() => queryClient.invalidateQueries({ queryKey: trackingKey }));
  }, [appActive, isOnline, driverStatus, mutate, queryClient]);
}
