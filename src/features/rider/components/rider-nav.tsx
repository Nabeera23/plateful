"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { History, House, Package, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { href: "/rider", label: "Home", icon: House },
  { href: "/rider/deliveries", label: "Deliveries", icon: Package },
  { href: "/rider/history", label: "History", icon: History },
  { href: "/rider/profile", label: "Profile", icon: UserRound },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/rider" ? pathname === "/rider" : pathname.startsWith(href);
}

/**
 * Bottom tab bar on phones, inline links in the header on larger screens.
 * The current URL is only known at request time, so the highlighted tab
 * streams in; until then the nav renders with no tab highlighted.
 */
export function RiderNav({ variant }: { variant: "top" | "bottom" }) {
  return (
    <Suspense fallback={<NavView variant={variant} pathname="" />}>
      <CurrentNav variant={variant} />
    </Suspense>
  );
}

function CurrentNav({ variant }: { variant: "top" | "bottom" }) {
  return <NavView variant={variant} pathname={usePathname()} />;
}

function NavView({ variant, pathname }: { variant: "top" | "bottom"; pathname: string }) {

  if (variant === "top") {
    return (
      <nav className="hidden items-center gap-1 md:flex" aria-label="Rider">
        {links.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              isActive(pathname, href) ? "bg-forest-700 text-cream-50" : "text-ink-700 hover:bg-sage-100",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Rider"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-cream-200 bg-white/95 backdrop-blur pb-safe md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {links.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 pt-2.5 pb-1.5 text-xs font-semibold transition-colors",
                  active ? "text-forest-700" : "text-ink-400",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-14 items-center justify-center rounded-full transition-colors",
                    active && "bg-sage-200",
                  )}
                >
                  <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
