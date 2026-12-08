import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

// "(auth)" is a route group: it shares this layout without adding to the URL.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center bg-cream-100 px-5 py-8">
      <Logo className="mb-8" />
      <div className="w-full max-w-md rounded-[1.75rem] border border-cream-200 bg-cream-50 p-6 shadow-soft sm:p-8">
        {children}
      </div>
    </main>
  );
}
