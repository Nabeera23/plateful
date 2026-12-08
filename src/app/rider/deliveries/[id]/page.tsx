import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, MessageSquareText, Route } from "lucide-react";
import { DeliveryStatusBadge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { SectionTitle, Skeleton } from "@/components/ui/misc";
import { DeliveryActions } from "@/features/rider/components/delivery-actions";
import { StatusTimeline } from "@/features/rider/components/status-timeline";
import { StopCard } from "@/features/rider/components/stop-card";
import { getDeliveryForRider } from "@/features/rider/queries";
import { requireRole } from "@/lib/auth/dal";
import { routeBetween } from "@/lib/maps";
import { formatDateTime, formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "Delivery details" };

export default function DeliveryDetailPage({ params }: PageProps<"/rider/deliveries/[id]">) {
  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/rider/deliveries"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-forest-700 hover:underline"
      >
        <ArrowLeft className="size-4" /> Deliveries
      </Link>
      <Suspense fallback={<DetailSkeleton />}>
        <DeliveryDetail params={params} />
      </Suspense>
    </div>
  );
}

async function DeliveryDetail({ params }: Pick<PageProps<"/rider/deliveries/[id]">, "params">) {
  const user = await requireRole("rider");
  const { id } = await params;
  const delivery = await getDeliveryForRider(user.id, id);

  // Not found, or assigned to someone else: behave exactly the same, so
  // riders cannot probe for other riders' deliveries.
  if (!delivery) notFound();

  const order = delivery.order;
  const isOpen = !["delivered", "cancelled"].includes(delivery.status);
  const headingToPickup = delivery.status === "assigned" || delivery.status === "accepted";

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">#{order?.order_number ?? "Order"}</h1>
          <p className="text-sm text-ink-500">Placed {formatDateTime(order?.created_at)}</p>
          {order?.scheduled_for ? (
            <p className="text-sm font-semibold text-honey-600">Deliver by {formatDateTime(order.scheduled_for)}</p>
          ) : null}
        </div>
        <DeliveryStatusBadge status={delivery.status} />
      </div>

      <Card>
        <CardBody>
          <StatusTimeline delivery={delivery} />
        </CardBody>
      </Card>

      {isOpen ? (
        <div className="sticky bottom-24 z-20 rounded-[1.75rem] border border-cream-200 bg-white/95 p-4 shadow-lift backdrop-blur md:static md:shadow-soft">
          <DeliveryActions deliveryId={delivery.id} status={delivery.status} />
        </div>
      ) : null}

      {delivery.instructions ? (
        <div className="flex gap-3 rounded-card bg-honey-100 p-4 text-honey-600">
          <MessageSquareText className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="text-sm font-bold">Delivery instructions</p>
            <p className="text-ink-900">{delivery.instructions}</p>
          </div>
        </div>
      ) : null}

      <section className="flex flex-col gap-3">
        <SectionTitle
          action={
            <a
              href={routeBetween(
                { address: delivery.pickup_address, lat: delivery.pickup_lat, lng: delivery.pickup_lng },
                { address: delivery.dropoff_address, lat: delivery.dropoff_lat, lng: delivery.dropoff_lng },
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm font-semibold text-forest-700"
            >
              <Route className="size-4" /> Full route
            </a>
          }
        >
          Route
        </SectionTitle>
        <StopCard
          kind="pickup"
          name={delivery.pickup_name}
          address={delivery.pickup_address}
          phone={isOpen ? delivery.pickup_phone : null}
          lat={delivery.pickup_lat}
          lng={delivery.pickup_lng}
          highlight={isOpen && headingToPickup}
          showMap={isOpen && headingToPickup}
        />
        <StopCard
          kind="dropoff"
          name={delivery.dropoff_name}
          address={delivery.dropoff_address}
          phone={isOpen ? delivery.dropoff_phone : null}
          lat={delivery.dropoff_lat}
          lng={delivery.dropoff_lng}
          highlight={isOpen && !headingToPickup}
          showMap={isOpen && !headingToPickup}
        />
      </section>

      {order ? (
        <section>
          <SectionTitle>Order</SectionTitle>
          <Card>
            <ul className="divide-y divide-cream-200">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="text-ink-900">
                    <span className="mr-2 font-semibold text-forest-700">{item.quantity}×</span>
                    {item.name}
                  </span>
                  <span className="text-sm text-ink-500">{formatPrice(item.quantity * item.unit_price)}</span>
                </li>
              ))}
            </ul>
            <dl className="flex flex-col gap-1.5 border-t border-cream-200 bg-cream-50 px-5 py-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-500">Subtotal</dt>
                <dd>{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-500">Delivery fee</dt>
                <dd>{formatPrice(order.delivery_fee)}</dd>
              </div>
              <div className="flex justify-between text-base font-semibold text-forest-800">
                <dt>Total</dt>
                <dd>{formatPrice(order.total)}</dd>
              </div>
            </dl>
          </Card>
        </section>
      ) : null}
    </>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading delivery">
      <Skeleton className="h-16 w-2/3" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-56" />
      <Skeleton className="h-56" />
    </div>
  );
}
