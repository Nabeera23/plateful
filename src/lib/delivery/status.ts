import type { DeliveryStatus, OrderStatus } from "@/types/database";

/**
 * Shared delivery and order status vocabulary. The Rider, Customer and Admin
 * modules all use this file, so a status looks and reads the same everywhere.
 * The database enforces the same transitions (rider_update_delivery_status).
 */

export type StatusTone = "neutral" | "info" | "warning" | "progress" | "success" | "danger";

export const DELIVERY_STATUS_META: Record<DeliveryStatus, { label: string; tone: StatusTone }> = {
  pending: { label: "Awaiting rider", tone: "neutral" },
  assigned: { label: "New request", tone: "warning" },
  accepted: { label: "Accepted", tone: "info" },
  picked_up: { label: "Picked up", tone: "progress" },
  out_for_delivery: { label: "Out for delivery", tone: "progress" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  pending: { label: "Order placed", tone: "neutral" },
  confirmed: { label: "Confirmed", tone: "info" },
  preparing: { label: "Being prepared", tone: "info" },
  ready_for_pickup: { label: "Ready for pickup", tone: "warning" },
  picked_up: { label: "Picked up", tone: "progress" },
  out_for_delivery: { label: "On the way", tone: "progress" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

/** The five steps a rider moves through, in order. */
export const RIDER_STEPS = [
  "assigned",
  "accepted",
  "picked_up",
  "out_for_delivery",
  "delivered",
] as const satisfies readonly DeliveryStatus[];

export const ACTIVE_STATUSES = ["accepted", "picked_up", "out_for_delivery"] as const satisfies readonly DeliveryStatus[];
export const OPEN_STATUSES = ["assigned", ...ACTIVE_STATUSES] as const satisfies readonly DeliveryStatus[];
export const FINISHED_STATUSES = ["delivered", "cancelled"] as const satisfies readonly DeliveryStatus[];

export type NextRiderStep = {
  to: Extract<DeliveryStatus, "picked_up" | "out_for_delivery" | "delivered">;
  label: string;
  hint: string;
  confirmTitle: string;
  confirmBody: string;
};

/** What the big button on a delivery should do next. */
export function nextRiderStep(status: DeliveryStatus): NextRiderStep | null {
  switch (status) {
    case "accepted":
      return {
        to: "picked_up",
        label: "Confirm pickup",
        hint: "Tap once you have the meal from the kitchen.",
        confirmTitle: "Picked up the order?",
        confirmBody: "Confirm you have collected the meal from the chef.",
      };
    case "picked_up":
      return {
        to: "out_for_delivery",
        label: "Start delivery",
        hint: "Tap when you head out to the customer.",
        confirmTitle: "Heading to the customer?",
        confirmBody: "The customer will see that their meal is on the way.",
      };
    case "out_for_delivery":
      return {
        to: "delivered",
        label: "Mark as delivered",
        hint: "Tap after handing the meal to the customer.",
        confirmTitle: "Delivered?",
        confirmBody: "Only confirm once the customer has received the meal. This cannot be undone.",
      };
    default:
      return null;
  }
}

/** Timestamp column for each step, used to draw the progress timeline. */
export const STEP_TIMESTAMP: Record<(typeof RIDER_STEPS)[number], string> = {
  assigned: "assigned_at",
  accepted: "accepted_at",
  picked_up: "picked_up_at",
  out_for_delivery: "out_for_delivery_at",
  delivered: "delivered_at",
};
