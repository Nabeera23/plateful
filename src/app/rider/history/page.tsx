import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { DeliveryStatusBadge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, Skeleton } from "@/components/ui/misc";
import { HISTORY_PAGE_SIZE, listHistory } from "@/features/rider/queries";
import { requireRole } from "@/lib/auth/dal";
import { cn, formatDate, formatPrice, formatTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Delivery history" };

export default function HistoryPage({ searchParams }: PageProps<"/rider/history">) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="History" subtitle="Completed and cancelled deliveries." />
      <Suspense fallback={<HistorySkeleton />}>
        <HistoryList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HistoryList({ searchParams }: Pick<PageProps<"/rider/history">, "searchParams">) {
  const user = await requireRole("rider");
  const rawPage = Number((await searchParams).page);
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const { items, total } = await listHistory(user.id, page);
  const pageCount = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));

  if (total === 0) {
    return (
      <EmptyState
        icon={<History className="size-5" />}
        title="No past deliveries yet"
        body="Every delivery you complete will be listed here."
      />
    );
  }

  return (
    <>
      <p className="text-sm text-ink-500">
        {total} {total === 1 ? "delivery" : "deliveries"}
      </p>
      <Card>
        <ul className="divide-y divide-cream-200">
          {items.map((delivery) => {
            const when = delivery.delivered_at ?? delivery.cancelled_at ?? delivery.updated_at;
            return (
              <li key={delivery.id}>
                <Link
                  href={`/rider/deliveries/${delivery.id}`}
                  className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-cream-50"
                >
                  <div className="w-14 shrink-0 text-center">
                    <p className="font-display text-lg leading-none font-semibold text-forest-800">
                      {formatDate(when).split(" ").slice(0, 2).join(" ")}
                    </p>
                    <p className="mt-1 text-xs text-ink-500">{formatTime(when)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-900">#{delivery.order?.order_number}</p>
                    <p className="truncate text-sm text-ink-500">To {delivery.dropoff_address}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <DeliveryStatusBadge status={delivery.status} />
                    <span className="text-sm font-semibold text-ink-700">{formatPrice(delivery.order?.total)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>

      {pageCount > 1 ? (
        <nav className="flex items-center justify-between" aria-label="Pages">
          <PageLink page={page - 1} disabled={page <= 1}>
            <ChevronLeft className="size-4" /> Newer
          </PageLink>
          <span className="text-sm text-ink-500">
            Page {page} of {pageCount}
          </span>
          <PageLink page={page + 1} disabled={page >= pageCount}>
            Older <ChevronRight className="size-4" />
          </PageLink>
        </nav>
      ) : null}
    </>
  );
}

function PageLink({ page, disabled, children }: { page: number; disabled: boolean; children: ReactNode }) {
  if (disabled) {
    return <span className={cn(buttonClasses("outline", "sm"), "pointer-events-none opacity-40")}>{children}</span>;
  }
  return (
    <Link href={page === 1 ? "/rider/history" : `/rider/history?page=${page}`} className={buttonClasses("outline", "sm")}>
      {children}
    </Link>
  );
}

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading history">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-96" />
    </div>
  );
}
