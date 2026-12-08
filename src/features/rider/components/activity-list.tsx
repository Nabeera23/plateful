import Link from "next/link";
import { Bike, CircleCheck, CircleX, Inbox, PackageCheck, Truck, UserCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { formatDateTime } from "@/lib/utils";
import type { ActivityItem } from "../queries";

function describe(item: ActivityItem) {
  switch (item.event_type) {
    case "assigned":
      return { icon: Inbox, text: "New delivery assigned" };
    case "accepted":
      return { icon: UserCheck, text: "You accepted the delivery" };
    case "declined":
      return { icon: CircleX, text: "You declined the delivery" };
    case "cancelled":
      return { icon: CircleX, text: "Order was cancelled" };
    case "status_changed":
      if (item.to_status === "picked_up") return { icon: PackageCheck, text: "Picked up from the kitchen" };
      if (item.to_status === "out_for_delivery") return { icon: Truck, text: "Out for delivery" };
      if (item.to_status === "delivered") return { icon: CircleCheck, text: "Delivered to the customer" };
      return { icon: Bike, text: "Status updated" };
    default:
      return { icon: Bike, text: "Delivery updated" };
  }
}

export function ActivityList({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="size-5" />}
        title="No activity yet"
        body="Your accepted, picked up and delivered orders will show up here."
      />
    );
  }

  return (
    <Card>
      <ul className="divide-y divide-cream-200">
        {items.map((item) => {
          const { icon: Icon, text } = describe(item);
          const orderNumber = item.delivery?.order?.order_number;
          const content = (
            <>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sage-100 text-forest-700">
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-900">{text}</span>
                <span className="block text-sm text-ink-500">
                  {orderNumber ? `#${orderNumber} · ` : ""}
                  {formatDateTime(item.created_at)}
                </span>
              </span>
            </>
          );
          return (
            <li key={item.id}>
              {item.delivery ? (
                <Link
                  href={`/rider/deliveries/${item.delivery.id}`}
                  className="flex items-center gap-3 px-5 py-3.5 hover:bg-cream-50"
                >
                  {content}
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-5 py-3.5">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
