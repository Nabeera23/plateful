"use client";

import { useOptimistic, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { setOnlineAction } from "../actions";

/** Large online/offline switch. Updates instantly, rolls back on error. */
export function OnlineToggle({ isOnline, tone = "light" }: { isOnline: boolean; tone?: "light" | "dark" }) {
  const [optimistic, setOptimistic] = useOptimistic(isOnline);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  function toggle() {
    const next = !optimistic;
    startTransition(async () => {
      setOptimistic(next);
      const result = await setOnlineAction(next);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={optimistic}
      aria-busy={pending}
      onClick={toggle}
      disabled={pending}
      className={cn(
        "flex h-14 w-full items-center justify-between gap-3 rounded-full px-2 pl-5 text-left transition-colors",
        tone === "dark" ? "bg-forest-900/40 text-cream-50" : "bg-cream-100 text-forest-800",
      )}
    >
      <span className="flex items-center gap-2.5 font-semibold">
        <span
          className={cn(
            "size-2.5 rounded-full",
            optimistic ? "bg-sage-300 shadow-[0_0_0_4px_rgb(163_177_138/0.35)]" : "bg-ink-400",
          )}
          aria-hidden
        />
        {optimistic ? "You are online" : "You are offline"}
      </span>
      <span
        className={cn(
          "relative h-10 w-[4.25rem] rounded-full transition-colors",
          optimistic ? "bg-sage-400" : "bg-ink-200",
        )}
        aria-hidden
      >
        <span
          className={cn(
            "absolute top-1 size-8 rounded-full bg-white shadow-soft transition-all",
            optimistic ? "left-[calc(100%-2.25rem)]" : "left-1",
          )}
        />
      </span>
    </button>
  );
}
