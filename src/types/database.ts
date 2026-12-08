/**
 * Database types for Supabase.
 *
 * This file mirrors supabase/migrations. Once your Supabase project is set up
 * you can regenerate it automatically with:
 *
 *   npx supabase gen types typescript --project-id <your-project-id> > src/types/database.ts
 *
 * (Keep the helper types at the bottom if you regenerate.)
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "customer" | "chef" | "rider" | "admin";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type DeliveryStatus =
  | "pending"
  | "assigned"
  | "accepted"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type DeliveryEventType =
  | "created"
  | "assigned"
  | "accepted"
  | "declined"
  | "status_changed"
  | "cancelled";

type ProfileRow = {
  id: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

type RiderProfileRow = {
  rider_id: string;
  is_online: boolean;
  vehicle_type: "bicycle" | "motorbike" | "scooter" | "car" | null;
  vehicle_number: string | null;
  city: string | null;
  last_online_at: string | null;
  created_at: string;
  updated_at: string;
};

type ChefProfileRow = {
  chef_id: string;
  kitchen_name: string;
  pickup_address: string;
  pickup_lat: number | null;
  pickup_lng: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type OrderRow = {
  id: string;
  order_number: string;
  customer_id: string;
  chef_id: string;
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  contact_name: string;
  contact_phone: string | null;
  delivery_address: string;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_instructions: string | null;
  scheduled_for: string | null;
  created_at: string;
  updated_at: string;
};

type OrderItemRow = {
  id: string;
  order_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  created_at: string;
};

type DeliveryRow = {
  id: string;
  order_id: string;
  rider_id: string | null;
  status: DeliveryStatus;
  pickup_name: string;
  pickup_address: string;
  pickup_phone: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_name: string;
  dropoff_address: string;
  dropoff_phone: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  instructions: string | null;
  assigned_at: string | null;
  accepted_at: string | null;
  picked_up_at: string | null;
  out_for_delivery_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

type DeliveryEventRow = {
  id: number;
  delivery_id: string;
  rider_id: string | null;
  actor_id: string | null;
  event_type: DeliveryEventType;
  from_status: DeliveryStatus | null;
  to_status: DeliveryStatus | null;
  note: string | null;
  created_at: string;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13";
  };
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Partial<ProfileRow> & { id: string };
        // App users may only change full_name, phone and avatar_url (enforced by column grants).
        Update: Partial<Omit<ProfileRow, "id">>;
        Relationships: [];
      };
      rider_profiles: {
        Row: RiderProfileRow;
        Insert: Partial<RiderProfileRow> & { rider_id: string };
        // App users may only change vehicle details (enforced by column grants).
        Update: Partial<Omit<RiderProfileRow, "rider_id">>;
        Relationships: [
          {
            foreignKeyName: "rider_profiles_rider_id_fkey";
            columns: ["rider_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chef_profiles: {
        Row: ChefProfileRow;
        Insert: Partial<ChefProfileRow> & { chef_id: string };
        Update: Partial<Pick<ChefProfileRow, "kitchen_name" | "pickup_address" | "pickup_lat" | "pickup_lng">>;
        Relationships: [
          {
            foreignKeyName: "chef_profiles_chef_id_fkey";
            columns: ["chef_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: OrderRow;
        Insert: Omit<Partial<OrderRow>, "total"> &
          Pick<OrderRow, "customer_id" | "chef_id" | "contact_name" | "delivery_address">;
        Update: Partial<Omit<OrderRow, "id" | "total" | "order_number">>;
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_chef_id_fkey";
            columns: ["chef_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: OrderItemRow;
        Insert: Omit<Partial<OrderItemRow>, "id"> & Pick<OrderItemRow, "order_id" | "name" | "quantity" | "unit_price">;
        Update: Partial<Omit<OrderItemRow, "id">>;
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      deliveries: {
        Row: DeliveryRow;
        // Writes are blocked for app users; use the rider_* / admin_* functions.
        Insert: Partial<DeliveryRow>;
        Update: Partial<DeliveryRow>;
        Relationships: [
          {
            foreignKeyName: "deliveries_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_rider_id_fkey";
            columns: ["rider_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_events: {
        Row: DeliveryEventRow;
        Insert: Partial<DeliveryEventRow>;
        Update: Partial<DeliveryEventRow>;
        Relationships: [
          {
            foreignKeyName: "delivery_events_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "deliveries";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      current_user_role: { Args: Record<string, never>; Returns: UserRole };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      rider_accept_delivery: { Args: { p_delivery_id: string }; Returns: DeliveryRow };
      rider_decline_delivery: { Args: { p_delivery_id: string; p_reason?: string | null }; Returns: undefined };
      rider_update_delivery_status: {
        Args: { p_delivery_id: string; p_status: DeliveryStatus };
        Returns: DeliveryRow;
      };
      rider_set_online: { Args: { p_online: boolean }; Returns: RiderProfileRow };
      admin_assign_delivery: { Args: { p_delivery_id: string; p_rider_id: string }; Returns: DeliveryRow };
    };
    Enums: {
      user_role: UserRole;
      order_status: OrderStatus;
      delivery_status: DeliveryStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

// ---------- Convenient row types used across the app ----------
export type Profile = ProfileRow;
export type RiderProfile = RiderProfileRow;
export type ChefProfile = ChefProfileRow;
export type Order = OrderRow;
export type OrderItem = OrderItemRow;
export type Delivery = DeliveryRow;
export type DeliveryEvent = DeliveryEventRow;
