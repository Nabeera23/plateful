import { Check } from "lucide-react";
import { DELIVERY_STATUS_META, RIDER_STEPS, STEP_TIMESTAMP } from "@/lib/delivery/status";
import { cn, formatTime } from "@/lib/utils";
import type { Delivery } from "@/types/database";

const STEP_LABEL: Record<(typeof RIDER_STEPS)[number], string> = {
  assigned: "Assigned",
  accepted: "Accepted",
  picked_up: "Picked up",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

/** Five step progress tracker with the time each step happened. */
export function StatusTimeline({ delivery }: { delivery: Delivery }) {
  if (delivery.status === "cancelled") {
    return (
      <p className="rounded-2xl bg-clay-100 px-4 py-3 text-sm font-semibold text-clay-600">
        {DELIVERY_STATUS_META.cancelled.label}: this order was cancelled.
      </p>
    );
  }

  const currentIndex = RIDER_STEPS.indexOf(delivery.status as (typeof RIDER_STEPS)[number]);

  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Delivery progress">
      {RIDER_STEPS.map((step, index) => {
        const done = index <= currentIndex;
        const current = index === currentIndex;
        const time = delivery[STEP_TIMESTAMP[step] as keyof Delivery] as string | null;
        return (
          <li key={step} className="flex flex-col items-center gap-1.5 text-center" aria-current={current ? "step" : undefined}>
            <div className="flex w-full items-center">
              <span className={cn("h-0.5 flex-1", index === 0 ? "opacity-0" : done ? "bg-forest-700" : "bg-cream-300")} />
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full border-2",
                  done ? "border-forest-700 bg-forest-700 text-cream-50" : "border-cream-300 bg-white text-ink-400",
                  current && "ring-4 ring-sage-200",
                )}
              >
                {done ? <Check className="size-4" strokeWidth={3} /> : <span className="text-xs font-bold">{index + 1}</span>}
              </span>
              <span
                className={cn(
                  "h-0.5 flex-1",
                  index === RIDER_STEPS.length - 1 ? "opacity-0" : index < currentIndex ? "bg-forest-700" : "bg-cream-300",
                )}
              />
            </div>
            <span className={cn("text-[0.7rem] leading-tight font-semibold", done ? "text-forest-800" : "text-ink-400")}>
              {STEP_LABEL[step]}
            </span>
            <span className="text-[0.65rem] text-ink-500">{time ? formatTime(time) : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
