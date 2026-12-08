/**
 * Database types for Supabase.
 *
 * This file mirrors supabase/migrations. You can regenerate it from your
 * Supabase project with:
 *
 *   npx supabase gen types typescript --project-id <your-project-id> > src/types/database.ts
 *
 * (If you regenerate, keep the convenience exports at the bottom.)
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

// ---------------------------------------------------------------- enums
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
export type DeliveryEventType = "created" | "assigned" | "accepted" | "declined" | "status_changed" | "cancelled";
export type ChefApprovalStatus = "pending" | "approved" | "rejected";
export type PlanDuration = "weekly" | "monthly";
export type SubscriptionStatus = "active" | "paused" | "cancelled" | "completed";
export type PaymentStatus = "pending" | "paid" | "refunded" | "failed";
export type PaymentMethod = "cash_on_delivery" | "bank_transfer" | "manual";
export type DonationFrequency = "one_time" | "weekly" | "monthly";
export type DonationStatus = "pledged" | "scheduled" | "delivered" | "cancelled";
export type MealCategory = "breakfast" | "lunch" | "dinner" | "snack" | "dessert" | "beverage";

// ---------------------------------------------------------------- rows
type ProfileRow = {
  id: string;
  role: UserRole;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  dietary_preferences: string[];
  allergens: string[];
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
  bio: string;
  cuisines: string[];
  service_area: string;
  photo_url: string | null;
  is_accepting_orders: boolean;
  is_active: boolean;
  approval_status: ChefApprovalStatus;
  approval_note: string | null;
  approved_at: string | null;
  rating_avg: number;
  rating_count: number;
  created_at: string;
  updated_at: string;
};

type ChefPickupLocationRow = {
  chef_id: string;
  address: string;
  lat: number | null;
  lng: number | null;
  updated_at: string;
};

type AddressRow = {
  id: string;
  customer_id: string;
  label: string;
  line1: string;
  area: string;
  city: string;
  lat: number | null;
  lng: number | null;
  instructions: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

type MealRow = {
  id: string;
  chef_id: string;
  name: string;
  description: string;
  price: number;
  category: MealCategory;
  cuisine: string;
  dietary_tags: string[];
  ingredients: string;
  allergens: string[];
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  prep_time_minutes: number;
  image_url: string | null;
  is_active: boolean;
  is_available: boolean;
  created_at: string;
  updated_at: string;
};

type SubscriptionPlanRow = {
  id: string;
  chef_id: string;
  name: string;
  description: string;
  duration: PlanDuration;
  price: number;
  deliveries_per_week: number;
  meals_per_delivery: number;
  available_days: number[];
  max_servings: number;
  max_subscribers: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type PlanMealRow = { plan_id: string; meal_id: string; position: number };

type SubscriptionRow = {
  id: string;
  customer_id: string;
  chef_id: string;
  plan_id: string;
  status: SubscriptionStatus;
  plan_name: string;
  duration: PlanDuration;
  unit_price: number;
  servings: number;
  total_price: number;
  deliveries_per_week: number;
  meals_per_delivery: number;
  delivery_days: number[];
  start_date: string;
  end_date: string;
  contact_name: string;
  contact_phone: string | null;
  delivery_address: string;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_instructions: string | null;
  paused_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

type OrderRow = {
  id: string;
  order_number: string;
  customer_id: string;
  chef_id: string;
  subscription_id: string | null;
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
  cancel_reason: string | null;
  cancelled_by: string | null;
  confirmed_at: string | null;
  ready_at: string | null;
  created_at: string;
  updated_at: string;
};

type OrderItemRow = {
  id: string;
  order_id: string;
  meal_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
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

type PaymentRow = {
  id: string;
  payer_id: string;
  chef_id: string | null;
  order_id: string | null;
  subscription_id: string | null;
  donation_id: string | null;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  provider_reference: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
};

type ReviewRow = {
  id: string;
  order_id: string;
  customer_id: string;
  chef_id: string;
  meal_id: string | null;
  rating: number;
  comment: string;
  reviewer_name: string;
  created_at: string;
};

type NgoPartnerRow = {
  id: string;
  name: string;
  description: string;
  city: string;
  logo_url: string | null;
  website: string | null;
  meal_price: number;
  is_demo: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type DonationRow = {
  id: string;
  donor_id: string;
  ngo_id: string;
  meals_count: number;
  unit_price: number;
  amount: number;
  frequency: DonationFrequency;
  status: DonationStatus;
  note: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

type ChatbotConversationRow = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type ChatbotMessageRow = {
  id: number;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  is_demo: boolean;
  created_at: string;
};

// ---------------------------------------------------------------- helpers
type Rel<Name extends string, Col extends string, Ref extends string, RefCol extends string, One extends boolean> = {
  foreignKeyName: Name;
  columns: [Col];
  isOneToOne: One;
  referencedRelation: Ref;
  referencedColumns: [RefCol];
};

/** Table definition. Writes are further limited by column grants and RLS. */
type Table<Row, Required extends keyof Row, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Required>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

export type Database = {
  __InternalSupabase: { PostgrestVersion: "13" };
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id">;
      rider_profiles: Table<
        RiderProfileRow,
        "rider_id",
        [Rel<"rider_profiles_rider_id_fkey", "rider_id", "profiles", "id", true>]
      >;
      chef_profiles: Table<
        ChefProfileRow,
        "chef_id",
        [Rel<"chef_profiles_chef_id_fkey", "chef_id", "profiles", "id", true>]
      >;
      chef_pickup_locations: Table<
        ChefPickupLocationRow,
        "chef_id",
        [Rel<"chef_pickup_locations_chef_id_fkey", "chef_id", "chef_profiles", "chef_id", true>]
      >;
      addresses: Table<
        AddressRow,
        "customer_id" | "line1" | "city",
        [Rel<"addresses_customer_id_fkey", "customer_id", "profiles", "id", false>]
      >;
      meals: Table<
        MealRow,
        "chef_id" | "name" | "price" | "category",
        [Rel<"meals_chef_id_fkey", "chef_id", "chef_profiles", "chef_id", false>]
      >;
      subscription_plans: Table<
        SubscriptionPlanRow,
        "chef_id" | "name" | "duration" | "price" | "deliveries_per_week" | "available_days",
        [Rel<"subscription_plans_chef_id_fkey", "chef_id", "chef_profiles", "chef_id", false>]
      >;
      plan_meals: Table<
        PlanMealRow,
        "plan_id" | "meal_id",
        [
          Rel<"plan_meals_plan_id_fkey", "plan_id", "subscription_plans", "id", false>,
          Rel<"plan_meals_meal_id_fkey", "meal_id", "meals", "id", false>,
        ]
      >;
      subscriptions: Table<
        SubscriptionRow,
        "customer_id" | "chef_id" | "plan_id",
        [
          Rel<"subscriptions_customer_id_fkey", "customer_id", "profiles", "id", false>,
          Rel<"subscriptions_chef_id_fkey", "chef_id", "chef_profiles", "chef_id", false>,
          Rel<"subscriptions_plan_id_fkey", "plan_id", "subscription_plans", "id", false>,
        ]
      >;
      orders: Table<
        OrderRow,
        "customer_id" | "chef_id" | "contact_name" | "delivery_address",
        [
          Rel<"orders_customer_id_fkey", "customer_id", "profiles", "id", false>,
          Rel<"orders_chef_id_fkey", "chef_id", "profiles", "id", false>,
          Rel<"orders_subscription_id_fkey", "subscription_id", "subscriptions", "id", false>,
          Rel<"orders_cancelled_by_fkey", "cancelled_by", "profiles", "id", false>,
        ]
      >;
      order_items: Table<
        OrderItemRow,
        "order_id" | "name" | "quantity" | "unit_price",
        [
          Rel<"order_items_order_id_fkey", "order_id", "orders", "id", false>,
          Rel<"order_items_meal_id_fkey", "meal_id", "meals", "id", false>,
        ]
      >;
      deliveries: Table<
        DeliveryRow,
        "order_id",
        [
          Rel<"deliveries_order_id_fkey", "order_id", "orders", "id", true>,
          Rel<"deliveries_rider_id_fkey", "rider_id", "profiles", "id", false>,
        ]
      >;
      delivery_events: Table<
        DeliveryEventRow,
        "delivery_id" | "event_type",
        [Rel<"delivery_events_delivery_id_fkey", "delivery_id", "deliveries", "id", false>]
      >;
      payments: Table<
        PaymentRow,
        "payer_id" | "amount" | "method",
        [
          Rel<"payments_order_id_fkey", "order_id", "orders", "id", false>,
          Rel<"payments_subscription_id_fkey", "subscription_id", "subscriptions", "id", false>,
          Rel<"payments_donation_id_fkey", "donation_id", "donations", "id", false>,
        ]
      >;
      reviews: Table<
        ReviewRow,
        "order_id" | "customer_id" | "rating",
        [
          Rel<"reviews_order_id_fkey", "order_id", "orders", "id", true>,
          Rel<"reviews_chef_id_fkey", "chef_id", "chef_profiles", "chef_id", false>,
          Rel<"reviews_meal_id_fkey", "meal_id", "meals", "id", false>,
        ]
      >;
      ngo_partners: Table<NgoPartnerRow, "name" | "meal_price">;
      donations: Table<
        DonationRow,
        "donor_id" | "ngo_id" | "meals_count",
        [Rel<"donations_ngo_id_fkey", "ngo_id", "ngo_partners", "id", false>]
      >;
      chatbot_conversations: Table<ChatbotConversationRow, "user_id">;
      chatbot_messages: Table<
        ChatbotMessageRow,
        "conversation_id" | "role" | "content",
        [Rel<"chatbot_messages_conversation_id_fkey", "conversation_id", "chatbot_conversations", "id", false>]
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      current_user_role: { Args: Record<string, never>; Returns: UserRole };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      // Rider
      rider_accept_delivery: { Args: { p_delivery_id: string }; Returns: DeliveryRow };
      rider_decline_delivery: { Args: { p_delivery_id: string; p_reason?: string | null }; Returns: undefined };
      rider_update_delivery_status: { Args: { p_delivery_id: string; p_status: DeliveryStatus }; Returns: DeliveryRow };
      rider_set_online: { Args: { p_online: boolean }; Returns: RiderProfileRow };
      // Customer
      place_order: {
        Args: { p_items: Json; p_address_id: string; p_instructions?: string | null; p_scheduled_for?: string | null };
        Returns: OrderRow;
      };
      create_subscription: {
        Args: {
          p_plan_id: string;
          p_delivery_days: number[];
          p_start_date: string;
          p_servings: number;
          p_address_id: string;
          p_instructions?: string | null;
        };
        Returns: SubscriptionRow;
      };
      customer_update_subscription: {
        Args: { p_subscription_id: string; p_action: "pause" | "resume" | "cancel" };
        Returns: SubscriptionRow;
      };
      customer_cancel_order: { Args: { p_order_id: string; p_reason?: string | null }; Returns: OrderRow };
      order_rider_contact: {
        Args: { p_order_id: string };
        Returns: { rider_name: string; rider_phone: string | null; rider_photo: string | null }[];
      };
      create_donation: {
        Args: { p_ngo_id: string; p_meals_count: number; p_frequency?: DonationFrequency; p_note?: string | null };
        Returns: DonationRow;
      };
      cancel_donation: { Args: { p_donation_id: string }; Returns: DonationRow };
      // Chef
      chef_update_order_status: {
        Args: { p_order_id: string; p_status: OrderStatus; p_reason?: string | null };
        Returns: OrderRow;
      };
      chef_confirm_subscription_payment: { Args: { p_payment_id: string }; Returns: PaymentRow };
      // Admin
      admin_assign_delivery: { Args: { p_delivery_id: string; p_rider_id: string }; Returns: DeliveryRow };
      admin_set_chef_approval: {
        Args: { p_chef_id: string; p_status: ChefApprovalStatus; p_note?: string | null };
        Returns: ChefProfileRow;
      };
    };
    Enums: {
      user_role: UserRole;
      order_status: OrderStatus;
      delivery_status: DeliveryStatus;
      chef_approval_status: ChefApprovalStatus;
      plan_duration: PlanDuration;
      subscription_status: SubscriptionStatus;
      payment_status: PaymentStatus;
      donation_frequency: DonationFrequency;
      donation_status: DonationStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

// ---------- Convenient row types used across the app ----------
export type Profile = ProfileRow;
export type RiderProfile = RiderProfileRow;
export type ChefProfile = ChefProfileRow;
export type ChefPickupLocation = ChefPickupLocationRow;
export type Address = AddressRow;
export type Meal = MealRow;
export type SubscriptionPlan = SubscriptionPlanRow;
export type Subscription = SubscriptionRow;
export type Order = OrderRow;
export type OrderItem = OrderItemRow;
export type Delivery = DeliveryRow;
export type DeliveryEvent = DeliveryEventRow;
export type Payment = PaymentRow;
export type Review = ReviewRow;
export type NgoPartner = NgoPartnerRow;
export type Donation = DonationRow;
export type ChatbotConversation = ChatbotConversationRow;
export type ChatbotMessage = ChatbotMessageRow;
