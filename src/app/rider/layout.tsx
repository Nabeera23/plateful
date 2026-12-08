import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Avatar, Skeleton } from "@/components/ui/misc";
import { RiderNav } from "@/features/rider/components/rider-nav";
import { RiderRealtime } from "@/features/rider/components/rider-realtime";
import { requireRole } from "@/lib/auth/dal";

/**
 * Shell for every /rider page: header, navigation and live updates.
 * The header and nav are static and appear instantly; the avatar needs
 * the session, so it streams in behind <Suspense>.
 */
export default function RiderLayout({ children }: LayoutProps<"/rider">) {
  return (
    <div className="min-h-dvh bg-cream-50">
      <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-4">
          <Logo href="/rider" />
          <RiderNav variant="top" />
          <Suspense fallback={<Skeleton className="size-9 rounded-full" />}>
            <HeaderUser />
          </Suspense>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5 pb-32 md:pb-12">{children}</main>

      <RiderNav variant="bottom" />
    </div>
  );
}

async function HeaderUser() {
  const user = await requireRole("rider");
  return (
    <>
      <Link href="/rider/profile" aria-label="Your profile">
        <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
      </Link>
      <RiderRealtime riderId={user.id} />
    </>
  );
}
