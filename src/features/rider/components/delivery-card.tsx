import Link from "next/link";
import { ChevronRight, MapPin, Store } from "lucide-react";
import { DeliveryStatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDateTime, formatPrice } from "@/lib/utils";
import type { DeliveryListItem } from "../queries";
import { DeliveryActions } from "./delivery-actions";

/** One delivery in a list: route summary, status, and (optionally) quick actions. */
export function DeliveryCard({
  delivery,
  showActions = false,
}: {
  delivery: DeliveryListItem;
  showActions?: boolean;
}) {
  const when =
    delivery.status === "delivered"
      ? `Delivered ${formatDateTime(delivery.delivered_at)}`
      : delivery.status === "cancelled"
        ? `Cancelled ${formatDateTime(delivery.cancelled_at)}`
        : delivery.order?.scheduled_for
          ? `Deliver by ${formatDateTime(delivery.order.scheduled_for)}`
          : `Assigned ${formatDateTime(delivery.assigned_at)}`;

  return (
    <Card className="overflow-hidden">
      <Link
        href={`/rider/deliveries/${delivery.id}`}
        prefetch={true}
        className="block p-5 transition-colors hover:bg-cream-50"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-display text-lg font-semibold text-forest-800">
              #{delivery.order?.order_number ?? "Order"}
            </p>
            <p className="text-sm text-ink-500">{when}</p>
          </div>
          <DeliveryStatusBadge status={delivery.status} />
        </div>

        <ol className="relative mt-4 flex flex-col gap-3 pl-7">
          <span className="absolute top-3 bottom-3 left-[0.6rem] w-px border-l border-dashed border-sage-400" aria-hidden />
          <li className="relative">
            <Store className="absolute top-0.5 -left-7 size-5 rounded-full bg-white text-sage-600" />
            <p className="text-sm font-semibold text-ink-900">{delivery.pickup_name}</p>
            <p className="line-clamp-1 text-sm text-ink-500">{delivery.pickup_address}</p>
          </li>
          <li className="relative">
            <MapPin className="absolute top-0.5 -left-7 size-5 rounded-full bg-white text-forest-700" />
            <p className="text-sm font-semibold text-ink-900">{delivery.dropoff_name}</p>
            <p className="line-clamp-1 text-sm text-ink-500">{delivery.dropoff_address}</p>
          </li>
        </ol>

        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="font-semibold text-ink-700">{formatPrice(delivery.order?.total)}</span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-forest-700">
            Details <ChevronRight className="size-4" />
          </span>
        </div>
      </Link>

      {showActions ? (
        <div className="border-t border-cream-200 bg-cream-50 p-4">
          <DeliveryActions deliveryId={delivery.id} status={delivery.status} compact />
        </div>
      ) : null}
    </Card>
  );
}
