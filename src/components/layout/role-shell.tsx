import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/misc";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

/**
 * Simple shared shell for the Customer, Chef and Admin areas.
 * Each module can replace this with its own navigation later.
 */
export function RoleShell({ role, children }: { role: UserRole; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-cream-50">
      <header className="sticky top-0 z-30 border-b border-cream-200 bg-cream-50/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-3">
            <Logo href={ROLE_HOME[role]} />
            <span className="rounded-full bg-sage-100 px-2.5 py-1 text-xs font-bold text-forest-700">
              {ROLE_LABEL[role]}
            </span>
          </div>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
      </main>
    </div>
  );
}
