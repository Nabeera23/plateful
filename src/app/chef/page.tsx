import type { Metadata } from "next";
import { ChefHat } from "lucide-react";
import { OrderStatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { requireRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { firstName, formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Kitchen" };

/** Starter chef page. The full Chef module (menus, orders, payouts) comes later. */
export default async function ChefPage() {
  const user = await requireRole("chef");
  const supabase = await createClient();
  const { data: orders } = await supabase
    .from("orders")
    .select("id, order_number, status, created_at, contact_name")
    .eq("chef_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={`Welcome, ${firstName(user.fullName)}`} subtitle="Your kitchen's orders." />
      {orders && orders.length > 0 ? (
        <Card>
          <ul className="divide-y divide-cream-200">
            {orders.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-4 px-5 py-4">
                <div>
                  <p className="font-semibold">#{order.order_number}</p>
                  <p className="text-sm text-ink-500">
                    For {order.contact_name} · {formatDateTime(order.created_at)}
                  </p>
                </div>
                <OrderStatusBadge status={order.status} />
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState
          icon={<ChefHat className="size-5" />}
          title="No orders yet"
          body="Menu management and order handling arrive with the Chef module."
        />
      )}
    </div>
  );
}
