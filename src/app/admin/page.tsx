import type { Metadata } from "next";
import { DeliveryStatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { AssignForm } from "@/features/admin/assign-form";
import { requireRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Admin" };

/**
 * Starter admin page: dispatch board for deliveries.
 * The full Admin module (users, chefs, subscriptions, reports) comes later.
 */
export default async function AdminPage() {
  await requireRole("admin");
  const supabase = await createClient();

  const [{ data: deliveries }, { data: riders }] = await Promise.all([
    supabase
      .from("deliveries")
      .select("id, status, rider_id, dropoff_address, pickup_name, updated_at, order:orders(order_number)")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("profiles")
      .select("id, full_name, rider:rider_profiles(is_online)")
      .eq("role", "rider")
      .order("full_name"),
  ]);

  const riderOptions = (riders ?? []).map((r) => ({
    id: r.id,
    name: r.full_name || "Unnamed rider",
    online: Boolean(r.rider?.is_online),
  }));
  const riderName = new Map(riderOptions.map((r) => [r.id, r.name]));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Dispatch" subtitle="Assign deliveries to riders. Status updates arrive live from riders." />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-cream-200 bg-cream-100 text-xs tracking-wide text-ink-500 uppercase">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Route</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Rider</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream-200">
            {(deliveries ?? []).map((d) => (
              <tr key={d.id} className="align-middle">
                <td className="px-4 py-3">
                  <p className="font-semibold">#{d.order?.order_number}</p>
                  <p className="text-xs text-ink-500">{formatDateTime(d.updated_at)}</p>
                </td>
                <td className="px-4 py-3">
                  <p>{d.pickup_name}</p>
                  <p className="text-xs text-ink-500">to {d.dropoff_address}</p>
                </td>
                <td className="px-4 py-3">
                  <DeliveryStatusBadge status={d.status} />
                </td>
                <td className="px-4 py-3">
                  {d.status === "pending" || d.status === "assigned" ? (
                    <AssignForm deliveryId={d.id} currentRiderId={d.rider_id} riders={riderOptions} />
                  ) : (
                    <span>{d.rider_id ? riderName.get(d.rider_id) ?? "Rider" : "None"}</span>
                  )}
                </td>
              </tr>
            ))}
            {(deliveries ?? []).length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-ink-500">
                  No deliveries yet. Run the seed script or place an order.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
