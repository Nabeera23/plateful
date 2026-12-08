import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Bike, CheckCircle2, ClipboardList, Hourglass } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, SectionTitle, Skeleton } from "@/components/ui/misc";
import { ActivityList } from "@/features/rider/components/activity-list";
import { DeliveryActions } from "@/features/rider/components/delivery-actions";
import { DeliveryCard } from "@/features/rider/components/delivery-card";
import { OnlineToggle } from "@/features/rider/components/online-toggle";
import { StatusTimeline } from "@/features/rider/components/status-timeline";
import {
  getActiveDelivery,
  getRecentActivity,
  getRiderProfile,
  getRiderStats,
  listDeliveries,
} from "@/features/rider/queries";
import { requireRole } from "@/lib/auth/dal";
import { firstName } from "@/lib/utils";

export const metadata: Metadata = { title: "Rider dashboard" };

export default function RiderDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Karachi" }).format(new Date()),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

async function Dashboard() {
  const user = await requireRole("rider");
  const [rider, stats, active, newRequests, activity] = await Promise.all([
    getRiderProfile(user.id),
    getRiderStats(user.id),
    getActiveDelivery(user.id),
    listDeliveries(user.id, "new"),
    getRecentActivity(user.id),
  ]);

  return (
    <div className="flex flex-col gap-7">
      {/* Welcome and availability */}
      <section className="rounded-[1.75rem] bg-forest-700 p-5 text-cream-50 shadow-lift sm:p-6">
        <p className="text-sm text-sage-200">{greeting()},</p>
        <h1 className="text-3xl font-semibold text-cream-50">{firstName(user.fullName)}</h1>
        <p className="mt-1 mb-5 text-sm text-sage-200">
          {rider?.is_online
            ? "Dispatch can send you new deliveries."
            : "Go online when you are ready to take deliveries."}
        </p>
        <OnlineToggle isOnline={rider?.is_online ?? false} tone="dark" />
      </section>

      {/* Stats */}
      <section className="grid grid-cols-3 gap-3" aria-label="Delivery summary">
        <Stat icon={<ClipboardList className="size-5" />} label="Assigned" value={stats.total} />
        <Stat icon={<Hourglass className="size-5" />} label="Pending" value={stats.pending} />
        <Stat icon={<CheckCircle2 className="size-5" />} label="Completed" value={stats.completed} />
      </section>

      {/* Active delivery */}
      <section>
        <SectionTitle>Active delivery</SectionTitle>
        {active ? (
          <Card className="overflow-hidden">
            <Link href={`/rider/deliveries/${active.id}`} prefetch={true} className="block p-5 hover:bg-cream-50">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-xl font-semibold text-forest-800">#{active.order?.order_number}</p>
                <span className="text-sm font-semibold text-forest-700">Open details</span>
              </div>
              <p className="mt-1 text-sm text-ink-500">
                {active.status === "accepted" ? `Pick up from ${active.pickup_name}` : `Deliver to ${active.dropoff_name}`}
              </p>
              <p className="text-sm text-ink-700">
                {active.status === "accepted" ? active.pickup_address : active.dropoff_address}
              </p>
              <div className="mt-5">
                <StatusTimeline delivery={active} />
              </div>
            </Link>
            <div className="border-t border-cream-200 bg-cream-50 p-4">
              <DeliveryActions deliveryId={active.id} status={active.status} compact />
            </div>
          </Card>
        ) : (
          <EmptyState
            icon={<Bike className="size-5" />}
            title="No active delivery"
            body={
              newRequests.length > 0
                ? "Accept a new request below to get started."
                : "When dispatch assigns you an order it will appear here."
            }
          />
        )}
      </section>

      {/* New requests */}
      {newRequests.length > 0 ? (
        <section>
          <SectionTitle
            action={
              <Link href="/rider/deliveries?tab=new" className="text-sm font-semibold text-forest-700">
                See all
              </Link>
            }
          >
            New requests ({newRequests.length})
          </SectionTitle>
          <div className="flex flex-col gap-3">
            {newRequests.slice(0, 3).map((delivery) => (
              <DeliveryCard key={delivery.id} delivery={delivery} showActions />
            ))}
          </div>
        </section>
      ) : null}

      {/* Recent activity */}
      <section>
        <SectionTitle
          action={
            <Link href="/rider/history" className="text-sm font-semibold text-forest-700">
              History
            </Link>
          }
        >
          Recent activity
        </SectionTitle>
        <ActivityList items={activity} />
      </section>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card className="flex flex-col gap-2 p-4">
      <span className="text-sage-600">{icon}</span>
      <span className="font-display text-3xl font-semibold text-forest-800">{value}</span>
      <span className="text-xs font-semibold text-ink-500">{label}</span>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-7" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-48 rounded-[1.75rem]" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-56" />
      <Skeleton className="h-40" />
    </div>
  );
}
