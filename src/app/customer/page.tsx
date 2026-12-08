import type { Metadata } from "next";
import { Salad } from "lucide-react";
import { OrderStatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { requireRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { firstName, formatDateTime, formatPrice } from "@/lib/utils";

export const metadata: Metadata = { title: "My orders" };

/**
 * Starter customer page: order tracking. Shows the same status the rider
 * sets, because the database keeps orders and deliveries in sync.
 * The full Customer module (menus, subscriptions, checkout) comes later.
 */
export default async function CustomerPage() {
  const user = await requireRole("customer");
  const supabase = await createClient();
  const { data: orders } = await supabase
    .from("orders")
    .select("id, order_number, status, total, created_at, delivery_address")
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`Hi ${firstName(user.fullName)}`} subtitle="Track your homemade meals." />
      {orders && orders.length > 0 ? (
        <Card>
          <ul className="divide-y divide-cream-200">
            {orders.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="font-semibold">#{order.order_number}</p>
                  <p className="text-sm text-ink-500">
                    {formatDateTime(order.created_at)} · {formatPrice(order.total)}
                  </p>
                </div>
                <OrderStatusBadge status={order.status} />
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          icon={<Salad className="size-5" />}
          title="No orders yet"
          body="Meal browsing and subscriptions arrive with the Customer module."
        />
      )}
    </div>
  );
}
