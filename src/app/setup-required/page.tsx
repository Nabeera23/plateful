import type { Metadata } from "next";
import { DatabaseZap } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Setup required", robots: { index: false } };

/** Shown when the deployment has no Supabase settings yet. */
export default function SetupRequiredPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-cream-100 px-5 text-center">
      <Logo />
      <div className="flex max-w-md flex-col items-center gap-3 rounded-[1.75rem] border border-cream-200 bg-cream-50 p-8 shadow-soft">
        <DatabaseZap className="size-8 text-sage-600" />
        <h1 className="text-2xl font-semibold">Database not connected yet</h1>
        <p className="text-ink-500">
          Plateful is deployed, but it has not been connected to its Supabase project. Add
          NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in the Vercel project settings and
          redeploy. See docs/SETUP.md, Part 7.
        </p>
      </div>
    </main>
  );
}
