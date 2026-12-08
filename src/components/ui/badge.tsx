import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  DELIVERY_STATUS_META,
  ORDER_STATUS_META,
  type StatusTone,
} from "@/lib/delivery/status";
import type { DeliveryStatus, OrderStatus } from "@/types/database";

const tones: Record<StatusTone, string> = {
  neutral: "bg-cream-200 text-ink-700",
  info: "bg-sky-100 text-sky-600",
  warning: "bg-honey-100 text-honey-600",
  progress: "bg-sage-100 text-sage-700",
  success: "bg-forest-700 text-cream-50",
  danger: "bg-clay-100 text-clay-600",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const meta = DELIVERY_STATUS_META[status];
  return (
    <Badge tone={meta.tone}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {meta.label}
    </Badge>
  );
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
