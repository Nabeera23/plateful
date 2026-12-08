import "server-only";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_STATUSES, FINISHED_STATUSES, OPEN_STATUSES } from "@/lib/delivery/status";
import type { Delivery, DeliveryEvent } from "@/types/database";

/**
 * Read functions for the Rider module. Every query filters by rider_id AND
 * Row Level Security enforces the same rule in the database, so a rider can
 * never load another rider's deliveries even if the code had a bug.
 */

export type DeliveryListItem = Delivery & {
  order: { order_number: string; total: number; scheduled_for: string | null } | null;
};

export type DeliveryDetail = Delivery & {
  order: {
    order_number: string;
    subtotal: number;
    delivery_fee: number;
    total: number;
    scheduled_for: string | null;
    created_at: string;
    items: { id: string; name: string; quantity: number; unit_price: number }[];
  } | null;
};

export type ActivityItem = Pick<DeliveryEvent, "id" | "event_type" | "from_status" | "to_status" | "note" | "created_at"> & {
  delivery: { id: string; order: { order_number: string } | null } | null;
};

const LIST_SELECT = "*, order:orders(order_number, total, scheduled_for)";

export async function getRiderStats(riderId: string) {
  const supabase = await createClient();
  const count = (statuses?: readonly string[]) => {
    let query = supabase.from("deliveries").select("id", { count: "exact", head: true }).eq("rider_id", riderId);
    if (statuses) query = query.in("status", statuses as Delivery["status"][]);
    return query;
  };

  const [total, pending, completed] = await Promise.all([
    count(),
    count(OPEN_STATUSES),
    count(["delivered"]),
  ]);

  return {
    total: total.count ?? 0,
    pending: pending.count ?? 0,
    completed: completed.count ?? 0,
  };
}

/** The delivery the rider is working on right now (most recently accepted). */
export async function getActiveDelivery(riderId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("deliveries")
    .select(LIST_SELECT)
    .eq("rider_id", riderId)
    .in("status", [...ACTIVE_STATUSES])
    .order("accepted_at", { ascending: false })
    .limit(1)
    .maybeSingle<DeliveryListItem>();
  return data;
}

export type DeliveryFilter = "new" | "active" | "open";

export async function listDeliveries(riderId: string, filter: DeliveryFilter): Promise<DeliveryListItem[]> {
  const statuses =
    filter === "new" ? (["assigned"] as const) : filter === "active" ? ACTIVE_STATUSES : OPEN_STATUSES;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("deliveries")
    .select(LIST_SELECT)
    .eq("rider_id", riderId)
    .in("status", [...statuses])
    .order("assigned_at", { ascending: true })
    .returns<DeliveryListItem[]>();

  if (error) throw new Error("Could not load deliveries");
  return data ?? [];
}

export const HISTORY_PAGE_SIZE = 15;

export async function listHistory(riderId: string, page: number) {
  const from = (page - 1) * HISTORY_PAGE_SIZE;
  const supabase = await createClient();
  const { data, error, count } = await supabase
    .from("deliveries")
    .select(LIST_SELECT, { count: "exact" })
    .eq("rider_id", riderId)
    .in("status", [...FINISHED_STATUSES])
    .order("updated_at", { ascending: false })
    .range(from, from + HISTORY_PAGE_SIZE - 1)
    .returns<DeliveryListItem[]>();

  if (error) throw new Error("Could not load delivery history");
  return { items: data ?? [], total: count ?? 0 };
}

const idSchema = z.uuid();

export async function getDeliveryForRider(riderId: string, deliveryId: string): Promise<DeliveryDetail | null> {
  if (!idSchema.safeParse(deliveryId).success) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from("deliveries")
    .select(
      "*, order:orders(order_number, subtotal, delivery_fee, total, scheduled_for, created_at, items:order_items(id, name, quantity, unit_price))",
    )
    .eq("id", deliveryId)
    .eq("rider_id", riderId)
    .maybeSingle<DeliveryDetail>();

  return data;
}

export async function getRecentActivity(riderId: string, limit = 6): Promise<ActivityItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("delivery_events")
    .select("id, event_type, from_status, to_status, note, created_at, delivery:deliveries(id, order:orders(order_number))")
    .eq("rider_id", riderId)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ActivityItem[]>();
  return data ?? [];
}

export async function getRiderProfile(riderId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("rider_profiles").select("*").eq("rider_id", riderId).maybeSingle();
  return data;
}
