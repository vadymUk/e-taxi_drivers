// Mirrors supabase/migrations. Once the project is linked, regenerate with:
//   npx supabase gen types typescript --linked > src/types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          avatar_url: string | null;
          driver_status: Database['public']['Enums']['driver_status'];
          /** Rating as a driver (ratings from the passengers they drove). */
          driver_rating_avg: number;
          driver_rating_count: number;
          /** Rating as a passenger (ratings from their drivers). */
          passenger_rating_avg: number;
          passenger_rating_count: number;
          driver_rides_completed: number;
          /** Parcels are counted apart from rides. */
          driver_parcels_completed: number;
          passenger_parcels_completed: number;
          passenger_rides_completed: number;
          /** @deprecated Both roles together; kept for old app builds. Use driver_* / passenger_*. */
          rating_avg: number;
          /** @deprecated Use driver_rating_count / passenger_rating_count. */
          rating_count: number;
          /** @deprecated Use driver_rides_completed / passenger_rides_completed. */
          rides_completed: number;
          /** Set when the account was deleted: the profile stays as an empty tombstone. */
          deleted_at: string | null;
        } & Timestamps;
        Insert: never;
        Update: { full_name?: string; avatar_url?: string | null };
        Relationships: [];
      };
      profile_private: {
        Row: {
          id: string;
          phone: string | null;
          locale: string;
          consent_at: string | null;
          updated_at: string;
        };
        Insert: never;
        Update: { phone?: string | null; locale?: string; consent_at?: string | null };
        Relationships: [];
      };
      vehicles: {
        Row: {
          id: string;
          driver_id: string;
          make: string;
          model: string;
          color: string;
          plate: string;
          year: number | null;
          seats: number;
          class: Database['public']['Enums']['vehicle_class'];
          has_child_seat: boolean;
          pets_allowed: boolean;
          is_active: boolean;
        } & Timestamps;
        /** The driver adds and edits their own cars (RLS: driver_id = auth.uid()). */
        Insert: {
          driver_id: string;
          make: string;
          model: string;
          color: string;
          plate: string;
          year?: number | null;
          seats?: number;
          class?: Database['public']['Enums']['vehicle_class'];
          has_child_seat?: boolean;
          pets_allowed?: boolean;
          is_active?: boolean;
        };
        Update: {
          make?: string;
          model?: string;
          color?: string;
          plate?: string;
          year?: number | null;
          seats?: number;
          class?: Database['public']['Enums']['vehicle_class'];
          has_child_seat?: boolean;
          pets_allowed?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      rides: {
        Row: {
          id: string;
          /** A parcel has a parcel_details row; its passenger is the sender. */
          kind: Database['public']['Enums']['order_kind'];
          passenger_id: string;
          status: Database['public']['Enums']['ride_status'];
          pickup_address: string;
          pickup_lat: number;
          pickup_lng: number;
          pickup_point: unknown;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          dropoff_point: unknown;
          distance_m: number | null;
          duration_s: number | null;
          scheduled_at: string | null;
          passengers_count: number;
          children_count: number;
          child_seat_needed: boolean;
          luggage_small: number;
          luggage_large: number;
          has_pets: boolean;
          pets_note: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          comment: string | null;
          price_eur: number;
          final_price_eur: number | null;
          driver_id: string | null;
          vehicle_id: string | null;
          accepted_offer_id: string | null;
          cancelled_by: Database['public']['Enums']['party'] | null;
          cancel_reason: string | null;
          cancelled_at: string | null;
          expires_at: string;
          started_at: string | null;
          completed_at: string | null;
          /** When the driver got the "ride in 2 hours" reminder (scheduled rides). */
          driver_reminder_sent_at: string | null;
        } & Timestamps;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'rides_passenger_id_fkey'; columns: ['passenger_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
          { foreignKeyName: 'rides_driver_id_fkey'; columns: ['driver_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
          { foreignKeyName: 'rides_vehicle_id_fkey'; columns: ['vehicle_id']; isOneToOne: false; referencedRelation: 'vehicles'; referencedColumns: ['id'] },
        ];
      };
      /** Visible whenever the order is. The three sizes are all set or all null. */
      parcel_details: {
        Row: {
          ride_id: string;
          description: string;
          weight_kg: number;
          length_cm: number | null;
          width_cm: number | null;
          height_cm: number | null;
          is_fragile: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'parcel_details_ride_id_fkey'; columns: ['ride_id']; isOneToOne: true; referencedRelation: 'rides'; referencedColumns: ['id'] },
        ];
      };
      /** Sender only. The assigned driver uses get_parcel_recipient(). */
      parcel_private: {
        Row: {
          ride_id: string;
          recipient_name: string;
          recipient_phone: string;
          delivery_code: string;
          code_attempts: number;
          code_locked_until: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'parcel_private_ride_id_fkey'; columns: ['ride_id']; isOneToOne: true; referencedRelation: 'rides'; referencedColumns: ['id'] },
        ];
      };
      /** How the driver handed the parcel over. Sender and driver only. */
      parcel_deliveries: {
        Row: {
          ride_id: string;
          method: Database['public']['Enums']['parcel_handover'];
          reason: string | null;
          receiver_name: string | null;
          receiver_phone: string | null;
          receiver_relation: string | null;
          /** 'nova_poshta', 'ukrposhta' or a name typed by the driver. */
          carrier: string | null;
          tracking_number: string | null;
          /** Post office or address (post), or where it was left. */
          place: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'parcel_deliveries_ride_id_fkey'; columns: ['ride_id']; isOneToOne: true; referencedRelation: 'rides'; referencedColumns: ['id'] },
        ];
      };
      ride_offers: {
        Row: {
          id: string;
          ride_id: string;
          driver_id: string;
          vehicle_id: string | null;
          price_eur: number;
          last_proposed_by: Database['public']['Enums']['party'];
          eta_min: number | null;
          message: string | null;
          status: Database['public']['Enums']['offer_status'];
        } & Timestamps;
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'ride_offers_ride_id_fkey'; columns: ['ride_id']; isOneToOne: false; referencedRelation: 'rides'; referencedColumns: ['id'] },
          { foreignKeyName: 'ride_offers_driver_id_fkey'; columns: ['driver_id']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
          { foreignKeyName: 'ride_offers_vehicle_id_fkey'; columns: ['vehicle_id']; isOneToOne: false; referencedRelation: 'vehicles'; referencedColumns: ['id'] },
        ];
      };
      offer_price_events: {
        Row: {
          id: number;
          offer_id: string;
          proposed_by: Database['public']['Enums']['party'];
          price_eur: number;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      ride_cancellations: {
        Row: {
          id: number;
          ride_id: string;
          offer_id: string | null;
          user_id: string | null;
          party: Database['public']['Enums']['party'];
          reason: string;
          reopened: boolean;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'ride_cancellations_ride_id_fkey'; columns: ['ride_id']; isOneToOne: false; referencedRelation: 'rides'; referencedColumns: ['id'] },
          { foreignKeyName: 'ride_cancellations_offer_id_fkey'; columns: ['offer_id']; isOneToOne: false; referencedRelation: 'ride_offers'; referencedColumns: ['id'] },
        ];
      };
      messages: {
        Row: {
          id: string;
          offer_id: string;
          sender_id: string;
          body: string;
          created_at: string;
          read_at: string | null;
        };
        Insert: { offer_id: string; body: string; id?: string; sender_id?: string };
        Update: never;
        Relationships: [];
      };
      ratings: {
        Row: {
          id: string;
          ride_id: string;
          from_user: string;
          to_user: string;
          /** Who was rated: the ride's driver or its passenger. */
          to_role: Database['public']['Enums']['party'];
          stars: number;
          comment: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: 'ratings_ride_id_fkey'; columns: ['ride_id']; isOneToOne: false; referencedRelation: 'rides'; referencedColumns: ['id'] },
          { foreignKeyName: 'ratings_from_user_fkey'; columns: ['from_user']; isOneToOne: false; referencedRelation: 'profiles'; referencedColumns: ['id'] },
        ];
      };
      driver_locations: {
        Row: {
          driver_id: string;
          lat: number;
          lng: number;
          point: unknown;
          heading: number | null;
          speed: number | null;
          updated_at: string;
        };
        /** The approved driver writes only their own row (upsert on driver_id). */
        Insert: { driver_id: string; lat: number; lng: number; heading?: number | null; speed?: number | null };
        Update: { lat?: number; lng?: number; heading?: number | null; speed?: number | null };
        Relationships: [];
      };
      driver_settings: {
        Row: {
          driver_id: string;
          is_online: boolean;
          radius_km: number;
          updated_at: string;
          accepts_rides: boolean;
          /** null: never chosen, no parcel notifications. */
          accepts_parcels: boolean | null;
          /** Notifications about orders on the way while carrying someone or something. */
          push_rides_on_way: boolean;
          push_parcels_on_way: boolean;
        };
        /** Only through set_driver_online(), set_driver_services() and set_driver_on_way_push(). */
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          reported_id: string;
          ride_id: string | null;
          reason: Database['public']['Enums']['report_reason'];
          details: string | null;
          created_at: string;
        };
        /** Only through report_user(). */
        Insert: never;
        Update: never;
        Relationships: [];
      };
      blocks: {
        Row: { blocker_id: string; blocked_id: string; created_at: string };
        /** Only through block_user(); unblocking is a plain delete. */
        Insert: never;
        Update: never;
        Relationships: [];
      };
      push_tokens: {
        Row: { token: string; user_id: string; platform: string; app: string; updated_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_ride: {
        Args: {
          p_pickup_address: string;
          p_pickup_lat: number;
          p_pickup_lng: number;
          p_dropoff_address: string;
          p_dropoff_lat: number;
          p_dropoff_lng: number;
          p_price_eur: number;
          p_passengers_count?: number;
          p_children_count?: number;
          p_child_seat_needed?: boolean;
          p_luggage_small?: number;
          p_luggage_large?: number;
          p_has_pets?: boolean;
          p_pets_note?: string | null;
          p_payment_method?: Database['public']['Enums']['payment_method'];
          p_comment?: string | null;
          p_scheduled_at?: string | null;
          p_distance_m?: number | null;
          p_duration_s?: number | null;
        };
        Returns: string;
      };
      /** Raises too_many_active_parcels (3, apart from rides), invalid_phone, profile_incomplete, invalid_scheduled_at. */
      create_parcel: {
        Args: {
          p_pickup_address: string;
          p_pickup_lat: number;
          p_pickup_lng: number;
          p_dropoff_address: string;
          p_dropoff_lat: number;
          p_dropoff_lng: number;
          p_price_eur: number;
          p_description: string;
          p_weight_kg: number;
          p_recipient_name: string;
          p_recipient_phone: string;
          p_length_cm?: number | null;
          p_width_cm?: number | null;
          p_height_cm?: number | null;
          p_is_fragile?: boolean;
          p_payment_method?: Database['public']['Enums']['payment_method'];
          p_comment?: string | null;
          p_scheduled_at?: string | null;
          p_distance_m?: number | null;
          p_duration_s?: number | null;
        };
        Returns: string;
      };
      /** For the assigned driver while the delivery is active; otherwise no rows. */
      get_parcel_recipient: {
        Args: { p_ride_id: string };
        Returns: { recipient_name: string; recipient_phone: string }[];
      };
      /**
       * Finishes a delivery (from in_progress). After 5 wrong codes: code_locked for 15 minutes.
       * Raises reason_required, receiver_required, invalid_phone, post_details_required, place_required.
       */
      complete_parcel: {
        Args: {
          p_ride_id: string;
          p_method: Database['public']['Enums']['parcel_handover'];
          p_code?: string | null;
          p_reason?: string | null;
          p_receiver_name?: string | null;
          p_receiver_phone?: string | null;
          p_receiver_relation?: string | null;
          p_carrier?: string | null;
          p_tracking_number?: string | null;
          p_place?: string | null;
        };
        Returns: 'completed' | 'wrong_code' | 'code_locked';
      };
      /** What the driver takes; omitted = keep. Raises no_services when both are off. */
      set_driver_services: {
        Args: { p_rides?: boolean | null; p_parcels?: boolean | null };
        Returns: Database['public']['Tables']['driver_settings']['Row'];
      };
      /** Notifications about orders on the way; omitted = keep, both may be off. */
      set_driver_on_way_push: {
        Args: { p_rides?: boolean | null; p_parcels?: boolean | null };
        Returns: Database['public']['Tables']['driver_settings']['Row'];
      };
      /**
       * Seats of the car in use (else of the given or first active one) and how many
       * current rides take; taken may exceed seats. One row.
       */
      get_my_seats: {
        Args: { p_vehicle_id?: string | null };
        Returns: { seats: number; taken: number }[];
      };
      /** Open parcels with the pickup within the radius (max 300 km): on the way first, then nearest. */
      get_open_parcels_nearby: {
        Args: { p_lat: number; p_lng: number; p_radius_km?: number };
        Returns: {
          id: string;
          pickup_address: string;
          pickup_lat: number;
          pickup_lng: number;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          distance_m: number | null;
          duration_s: number | null;
          scheduled_at: string | null;
          description: string;
          weight_kg: number;
          length_cm: number | null;
          width_cm: number | null;
          height_cm: number | null;
          is_fragile: boolean;
          payment_method: Database['public']['Enums']['payment_method'];
          comment: string | null;
          price_eur: number;
          expires_at: string;
          created_at: string;
          pickup_distance_m: number;
          passenger_id: string;
          passenger_name: string;
          passenger_rating_avg: number;
          passenger_rating_count: number;
          passenger_parcels_completed: number;
          my_offer_id: string | null;
          my_offer_status: Database['public']['Enums']['offer_status'] | null;
          my_offer_price_eur: number | null;
          my_offer_last_proposed_by: Database['public']['Enums']['party'] | null;
          /** The driver is under way, and this order for "now" fits their route (and seats). */
          on_the_way: boolean;
        }[];
      };
      /** Raises not_approved_driver, invalid_price, ride_not_open, own_ride, blocked, no_vehicle, no_seats, offer_rejected. */
      make_offer: {
        Args: {
          p_ride_id: string;
          p_price_eur: number;
          p_eta_min?: number | null;
          p_message?: string | null;
          p_vehicle_id?: string | null;
        };
        Returns: string;
      };
      withdraw_offer: { Args: { p_offer_id: string }; Returns: undefined };
      advance_ride_status: {
        Args: { p_ride_id: string; p_status: Database['public']['Enums']['ride_status'] };
        Returns: undefined;
      };
      counter_offer: { Args: { p_offer_id: string; p_price_eur: number }; Returns: undefined };
      /** p_price_eur: the price the passenger saw; a different current price raises `price_changed`. */
      accept_offer: { Args: { p_offer_id: string; p_price_eur?: number | null }; Returns: undefined };
      reject_offer: { Args: { p_offer_id: string }; Returns: undefined };
      cancel_ride: {
        Args: { p_ride_id: string; p_reason: string; p_reopen?: boolean };
        Returns: undefined;
      };
      rate_ride: {
        Args: { p_ride_id: string; p_stars: number; p_comment?: string | null };
        Returns: undefined;
      };
      get_ride_contact: { Args: { p_ride_id: string }; Returns: string | null };
      get_user_reviews: {
        /** p_role: reviews of the user as a driver or as a passenger; omitted = both. */
        Args: {
          p_user_id: string;
          p_offset?: number;
          p_limit?: number;
          p_role?: Database['public']['Enums']['party'] | null;
        };
        /** Anonymous: no author or ride; `month` is the first day of the month (YYYY-MM-DD). */
        Returns: { stars: number; comment: string; month: string }[];
      };
      get_rating_breakdown: {
        Args: { p_user_id: string; p_role?: Database['public']['Enums']['party'] | null };
        Returns: { stars: number; count: number }[];
      };
      /** Needs name, phone, consent and an active car. Raises profile_incomplete, no_vehicle, driver_suspended. */
      become_driver: { Args: Record<string, never>; Returns: Database['public']['Enums']['driver_status'] };
      /** Going online needs an approved driver; radius 1…300 km (omitted = keep). Offline forgets the position. */
      set_driver_online: {
        Args: { p_online: boolean; p_radius_km?: number | null };
        Returns: Database['public']['Tables']['driver_settings']['Row'];
      };
      /** Open rides with the pickup within the radius (max 300 km): on the way first, then nearest. */
      get_open_rides_nearby: {
        Args: { p_lat: number; p_lng: number; p_radius_km?: number };
        Returns: {
          id: string;
          pickup_address: string;
          pickup_lat: number;
          pickup_lng: number;
          dropoff_address: string;
          dropoff_lat: number;
          dropoff_lng: number;
          distance_m: number | null;
          duration_s: number | null;
          scheduled_at: string | null;
          passengers_count: number;
          children_count: number;
          child_seat_needed: boolean;
          luggage_small: number;
          luggage_large: number;
          has_pets: boolean;
          pets_note: string | null;
          payment_method: Database['public']['Enums']['payment_method'];
          comment: string | null;
          price_eur: number;
          expires_at: string;
          created_at: string;
          /** From the given point to the pickup, metres in a straight line. */
          pickup_distance_m: number;
          passenger_id: string;
          passenger_name: string;
          passenger_rating_avg: number;
          passenger_rating_count: number;
          passenger_rides_completed: number;
          /** The driver's own offer on this ride, if any (never `rejected`: those rides are left out). */
          my_offer_id: string | null;
          my_offer_status: Database['public']['Enums']['offer_status'] | null;
          my_offer_price_eur: number | null;
          my_offer_last_proposed_by: Database['public']['Enums']['party'] | null;
          /** The driver is under way, and this order for "now" fits their route (and seats). */
          on_the_way: boolean;
        }[];
      };
      /** Completed rides with completed_at in [p_from, p_to). One row. */
      get_driver_earnings: {
        Args: { p_from: string; p_to: string };
        Returns: { total_eur: number; rides_count: number }[];
      };
      mark_chat_read: { Args: { p_offer_id: string }; Returns: undefined };
      register_push_token: {
        Args: { p_token: string; p_platform: string; p_app: string };
        Returns: undefined;
      };
      report_user: {
        Args: {
          p_user_id: string;
          p_reason: Database['public']['Enums']['report_reason'];
          p_details?: string | null;
          p_ride_id?: string | null;
        };
        Returns: undefined;
      };
      block_user: { Args: { p_user_id: string }; Returns: undefined };
      /** Raises `active_ride` while a ride with a driver is under way. */
      delete_my_account: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: {
      order_kind: 'ride' | 'parcel';
      parcel_handover: 'recipient' | 'other_person' | 'post' | 'left_at_place' | 'returned';
      ride_status:
        | 'open'
        | 'assigned'
        | 'driver_en_route'
        | 'driver_arrived'
        | 'in_progress'
        | 'completed'
        | 'cancelled'
        | 'expired';
      offer_status: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired';
      party: 'passenger' | 'driver';
      payment_method: 'cash' | 'card_to_driver' | 'bank_transfer';
      vehicle_class: 'standard' | 'comfort' | 'minivan' | 'wagon';
      driver_status: 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';
      report_reason:
        | 'unsafe_driving'
        | 'harassment'
        | 'no_show'
        | 'wrong_vehicle'
        | 'price_dispute'
        | 'fraud'
        | 'other';
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database['public'];
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];

export type Profile = Tables<'profiles'>;
export type ProfilePrivate = Tables<'profile_private'>;
export type Ride = Tables<'rides'>;
export type OrderKind = Enums<'order_kind'>;
export type ParcelDetails = Tables<'parcel_details'>;
export type ParcelPrivate = Tables<'parcel_private'>;
export type ParcelDelivery = Tables<'parcel_deliveries'>;
export type ParcelHandover = Enums<'parcel_handover'>;
export type RideStatus = Enums<'ride_status'>;
export type RideOffer = Tables<'ride_offers'>;
export type OfferStatus = Enums<'offer_status'>;
export type Party = Enums<'party'>;
export type Vehicle = Tables<'vehicles'>;
export type VehicleClass = Enums<'vehicle_class'>;
export type PaymentMethod = Enums<'payment_method'>;
export type ReportReason = Enums<'report_reason'>;
export type DriverStatus = Enums<'driver_status'>;
export type DriverSettings = Tables<'driver_settings'>;
export type OpenRideNearby = PublicSchema['Functions']['get_open_rides_nearby']['Returns'][number];
