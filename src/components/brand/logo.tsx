import Link from "next/link";
import { cn } from "@/lib/utils";

/** Plateful wordmark: a plate with a leaf, plus the name. */
export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2", className)} aria-label="Plateful home">
      <LogoMark />
      <span className="font-display text-2xl font-semibold tracking-tight text-forest-700">Plateful</span>
    </Link>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <circle cx="16" cy="16" r="15" fill="#344E41" />
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="#F7F4E9" strokeWidth="1.5" />
      <path d="M11 19.5c0-5 3.5-8.5 9.5-9-.4 6-4 9.5-9 9.5z" fill="#A3B18A" />
      <path d="M11.5 20.5 17 15" stroke="#344E41" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
