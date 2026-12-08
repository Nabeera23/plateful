import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PackageOpen } from "lucide-react";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { DeliveryCard } from "@/features/rider/components/delivery-card";
import { listDeliveries, type DeliveryFilter } from "@/features/rider/queries";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Deliveries" };

const TABS: { key: DeliveryFilter; label: string }[] = [
  { key: "open", label: "All open" },
  { key: "new", label: "New" },
  { key: "active", label: "In progress" },
];

const EMPTY: Record<DeliveryFilter, { title: string; body: string }> = {
  open: { title: "Nothing assigned", body: "Stay online. New deliveries from dispatch will appear here." },
  new: { title: "No new requests", body: "New assignments waiting for your answer show up here." },
  active: { title: "Nothing in progress", body: "Deliveries you have accepted show up here." },
};

function parseTab(value: unknown): DeliveryFilter {
  return value === "new" || value === "active" ? value : "open";
}

export default function DeliveriesPage({ searchParams }: PageProps<"/rider/deliveries">) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Deliveries" subtitle="Your assigned and in progress orders." />
      <Suspense fallback={<ListSkeleton />}>
        <DeliveriesList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function DeliveriesList({ searchParams }: Pick<PageProps<"/rider/deliveries">, "searchParams">) {
  const user = await requireRole("rider");
  const tab = parseTab((await searchParams).tab);
  const deliveries = await listDeliveries(user.id, tab);

  return (
    <>
      <nav className="flex gap-2 overflow-x-auto" aria-label="Filter deliveries">
        {TABS.map(({ key, label }) => (
          <Link
            key={key}
            href={key === "open" ? "/rider/deliveries" : `/rider/deliveries?tab=${key}`}
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors",
              tab === key ? "bg-forest-700 text-cream-50" : "bg-white text-ink-700 shadow-soft hover:bg-sage-100",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      {deliveries.length === 0 ? (
        <EmptyState icon={<PackageOpen className="size-5" />} title={EMPTY[tab].title} body={EMPTY[tab].body} />
      ) : (
        <div className="flex flex-col gap-3">
          {deliveries.map((delivery) => (
            <DeliveryCard key={delivery.id} delivery={delivery} showActions />
          ))}
        </div>
      )}
    </>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading deliveries">
      <Skeleton className="h-10 w-64 rounded-full" />
      <Skeleton className="h-52" />
      <Skeleton className="h-52" />
    </div>
  );
}
