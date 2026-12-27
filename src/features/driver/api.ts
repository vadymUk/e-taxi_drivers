import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { myProfileKey, useAuth } from '@/features/auth/auth-provider';
import {
  fetchTrackedRide,
  forgetDriverLocation,
  isDriverTrackingStarted,
  startDriverTracking,
  stopDriverTracking,
  type TrackingMode,
} from '@/features/driver/location-task';
import { useRealtimeRefresh } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';
import type { DriverSettings, OrderKind, Vehicle } from '@/types/database';

export const RADIUS_OPTIONS = [30, 75, 150, 300] as const;
export const DEFAULT_RADIUS_KM = 30;

const vehicleKey = (userId: string | undefined) => ['my-vehicle', userId] as const;
const settingsKey = (userId: string | undefined) => ['driver-settings', userId] as const;
export const trackingKey = ['driver-tracking'] as const;
/** What the driver has now and the seats taken (features/car). */
export const carKey = (userId: string | undefined) => ['car-now', userId] as const;
export const trackedRideKey = (userId: string | undefined) => ['tracked-ride', userId] as const;
const myPositionKey = (userId: string | undefined) => ['my-position', userId] as const;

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
      // The number of seats may have changed.
      void queryClient.invalidateQueries({ queryKey: carKey(userId) });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: myProfileKey(userId) }),
  });
}

// ---------------------------------------------------------------------------
// Online switch, radius and what the driver takes
// ---------------------------------------------------------------------------

type Settings = Pick<
  DriverSettings,
  'is_online' | 'radius_km' | 'accepts_rides' | 'accepts_parcels' | 'push_rides_on_way' | 'push_parcels_on_way'
>;

const toSettings = (row: DriverSettings): Settings => ({
  is_online: row.is_online,
  radius_km: row.radius_km,
  accepts_rides: row.accepts_rides,
  accepts_parcels: row.accepts_parcels,
  push_rides_on_way: row.push_rides_on_way,
  push_parcels_on_way: row.push_parcels_on_way,
});

/** What the driver takes: both unless they chose otherwise (null: not chosen yet, see useDefaultServices). */
export function takenKinds(settings: Settings | undefined): OrderKind[] {
  const kinds: OrderKind[] = [];
  if (settings?.accepts_rides !== false) kinds.push('ride');
  if (settings?.accepts_parcels !== false) kinds.push('parcel');
  return kinds;
}

export function useDriverSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: settingsKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await supabase
        .from('driver_settings')
        .select('is_online, radius_km, accepts_rides, accepts_parcels, push_rides_on_way, push_parcels_on_way')
        .eq('driver_id', userId!)
        .maybeSingle();
      if (error) throw error;
      // No row yet: the driver has never been online.
      return (
        data ?? {
          is_online: false,
          radius_km: DEFAULT_RADIUS_KM,
          accepts_rides: true,
          accepts_parcels: null,
          push_rides_on_way: true,
          push_parcels_on_way: true,
        }
      );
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
 * During a ride the passenger follows the driver: the updates keep running in
 * the ride mode whatever the switch says (the server keeps the position too).
 */
export function useSetOnline() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async ({ online, radiusKm }: { online: boolean; radiusKm?: number }) => {
      if (!userId) throw new Error('not_authenticated');
      const ride = await fetchTrackedRide(userId);
      if (online) {
        const started = await startDriverTracking({ prompt: true, mode: ride ? 'ride' : 'online' });
        if (started === 'services_off') throw new Error('location_off');
        if (started !== 'started') throw new Error('location_denied');
        try {
          return await setOnlineOnServer(true, radiusKm);
        } catch (e) {
          if (!ride) await stopDriverTracking();
          throw e;
        }
      }
      if (!ride) await stopDriverTracking();
      return setOnlineOnServer(false, radiusKm);
    },
    onSuccess: (row) => {
      queryClient.setQueryData(settingsKey(userId), toSettings(row));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: trackingKey }),
  });
}

/** What the driver takes: it decides the lists on the orders tab and the "nearby" notifications. */
export function useSetServices() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  return useMutation({
    mutationFn: async ({ rides, parcels }: { rides: boolean; parcels: boolean }) => {
      const { data, error } = await supabase.rpc('set_driver_services', { p_rides: rides, p_parcels: parcels });
      if (error) throw error;
      return data;
    },
    onSuccess: (row) => queryClient.setQueryData(settingsKey(userId), toSettings(row)),
  });
}

/**
 * Notifications about passengers or parcels on the way while the driver is
 * carrying someone or something. Off: the orders still show in the list.
 * The switch moves at once and goes back if the server refuses.
 */
export function useSetOnWayPush() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = settingsKey(session?.user.id);
  const show = (kind: OrderKind, on: boolean) =>
    queryClient.setQueryData<Settings>(
      key,
      (old) => old && { ...old, [kind === 'ride' ? 'push_rides_on_way' : 'push_parcels_on_way']: on },
    );

  return useMutation({
    // One after another, so a quick on and off ends as the driver left it.
    scope: { id: 'on-way-push' },
    mutationFn: async ({ kind, on }: { kind: OrderKind; on: boolean }) => {
      const { error } = await supabase.rpc('set_driver_on_way_push', kind === 'ride' ? { p_rides: on } : { p_parcels: on });
      if (error) throw error;
    },
    onMutate: async ({ kind, on }) => {
      await queryClient.cancelQueries({ queryKey: key });
      show(kind, on);
    },
    onError: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/**
 * Drivers take parcels unless they turn them off, but the server sends parcel
 * notifications only once an app that knows parcels has said so (older
 * versions could not open them). This says it, once per driver.
 */
export function useDefaultServices() {
  const { profile } = useAuth();
  const settings = useDriverSettings().data;
  const { mutate } = useSetServices();
  const undecided = profile?.driver_status === 'approved' && settings?.accepts_parcels === null;
  const rides = settings?.accepts_rides ?? true;

  useEffect(() => {
    if (undecided) mutate({ rides, parcels: true });
  }, [undecided, rides, mutate]);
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
 * Keeps the location updates in step with the server: the ride mode while the
 * passenger follows the driver (on the way, arrived, in progress), the online
 * mode while the driver is online, none otherwise. After a restart they resume
 * (only while the app is open: Android starts its foreground service only
 * then). When a ride ends and the driver is offline, the updates stop and the
 * last position is deleted. A driver who is no longer approved (suspended) is
 * taken offline.
 */
export function useDriverTrackingSync() {
  const { session, profile } = useAuth();
  const settings = useDriverSettings();
  const trackedRide = useTrackedRide();
  const setOnline = useSetOnline();
  const queryClient = useQueryClient();
  const appActive = useAppActive();

  const userId = session?.user.id;
  const isOnline = settings.data?.is_online;
  const hasRide = trackedRide.data === undefined ? undefined : trackedRide.data !== null;
  const driverStatus = profile?.driver_status;
  const { mutate } = setOnline;

  useEffect(() => {
    if (!appActive || !userId || isOnline === undefined || hasRide === undefined || !driverStatus) return;
    if (isOnline && driverStatus !== 'approved') {
      mutate({ online: false });
      return;
    }
    const mode: TrackingMode | null = hasRide ? 'ride' : isOnline ? 'online' : null;
    const sync = mode
      ? startDriverTracking({ prompt: false, mode })
      : stopDriverTracking().then((stopped) => (stopped ? forgetDriverLocation(userId) : undefined));
    sync
      .catch((e: unknown) => console.warn('[driver-location] sync failed', e))
      .finally(() => queryClient.invalidateQueries({ queryKey: trackingKey }));
  }, [appActive, userId, isOnline, hasRide, driverStatus, mutate, queryClient]);
}

// ---------------------------------------------------------------------------
// The ride the passenger follows, and the driver's own position
// ---------------------------------------------------------------------------

/**
 * The driver's ride that is on the way, arrived or in progress (null: none).
 * Live: the driver's rides and offers (a passenger who drops the driver
 * changes the offer, and the ride no longer carries the driver's id).
 */
export function useTrackedRide() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;

  useRealtimeRefresh(
    [
      { table: 'rides', filter: `driver_id=eq.${userId}` },
      { table: 'ride_offers', filter: `driver_id=eq.${userId}` },
    ],
    () => {
      void queryClient.invalidateQueries({ queryKey: trackedRideKey(userId) });
      void queryClient.invalidateQueries({ queryKey: carKey(userId) });
    },
    !!userId,
  );

  return useQuery({
    queryKey: trackedRideKey(userId),
    enabled: !!userId,
    queryFn: () => fetchTrackedRide(userId!),
  });
}

/** The driver's last shared position, live: the dot on the ride map. */
export function useMyPosition(enabled: boolean) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const userId = session?.user.id;
  const on = enabled && !!userId;

  useRealtimeRefresh(
    [{ table: 'driver_locations', filter: `driver_id=eq.${userId}` }],
    () => void queryClient.invalidateQueries({ queryKey: myPositionKey(userId) }),
    on,
  );

  return useQuery({
    queryKey: myPositionKey(userId),
    enabled: on,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('driver_locations')
        .select('lat, lng, updated_at')
        .eq('driver_id', userId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}
