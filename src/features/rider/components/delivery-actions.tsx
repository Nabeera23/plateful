"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/form";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { nextRiderStep } from "@/lib/delivery/status";
import type { DeliveryStatus } from "@/types/database";
import { acceptDeliveryAction, declineDeliveryAction, updateDeliveryStatusAction } from "../actions";

/**
 * The main action buttons for one delivery:
 *   assigned          -> Accept / Decline
 *   accepted          -> Confirm pickup
 *   picked_up         -> Start delivery
 *   out_for_delivery  -> Mark as delivered
 * Every step asks for confirmation first, so a stray tap does nothing.
 */
export function DeliveryActions({
  deliveryId,
  status,
  compact = false,
}: {
  deliveryId: string;
  status: DeliveryStatus;
  compact?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [reason, setReason] = useState("");
  const toast = useToast();

  function run(action: () => Promise<{ ok: true; message: string } | { ok: false; error: string }>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        toast.success(result.message);
        after?.();
      } else {
        toast.error(result.error);
      }
    });
  }

  if (status === "assigned") {
    return (
      <>
        <div className="grid grid-cols-[1fr_2fr] gap-3">
          <Button
            variant="outline"
            size={compact ? "lg" : "xl"}
            className="w-full"
            disabled={pending}
            onClick={() => setDeclineOpen(true)}
          >
            <X className="size-5" /> Decline
          </Button>
          <Button
            size={compact ? "lg" : "xl"}
            className="w-full"
            disabled={pending}
            onClick={() => run(() => acceptDeliveryAction(deliveryId))}
          >
            {pending ? <Spinner /> : <Check className="size-5" />} Accept
          </Button>
        </div>

        <Dialog open={declineOpen} onClose={() => setDeclineOpen(false)} title="Decline this delivery?">
          <p className="text-ink-500">It will go back to dispatch and be offered to another rider.</p>
          <Field label="Reason (optional)" htmlFor={`reason-${deliveryId}`}>
            <Textarea
              id={`reason-${deliveryId}`}
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              placeholder="For example: too far from my area"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" size="lg" onClick={() => setDeclineOpen(false)} disabled={pending}>
              Keep it
            </Button>
            <Button
              variant="danger"
              size="lg"
              disabled={pending}
              onClick={() => run(() => declineDeliveryAction(deliveryId, reason), () => setDeclineOpen(false))}
            >
              {pending ? <Spinner /> : null} Decline
            </Button>
          </div>
        </Dialog>
      </>
    );
  }

  const step = nextRiderStep(status);
  if (!step) return null;

  return (
    <>
      <div className="flex flex-col gap-2">
        <Button size={compact ? "lg" : "xl"} className="w-full" disabled={pending} onClick={() => setConfirmOpen(true)}>
          {pending ? <Spinner /> : null}
          {step.label}
        </Button>
        {!compact ? <p className="text-center text-sm text-ink-500">{step.hint}</p> : null}
      </div>

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={step.confirmTitle}>
        <p className="text-ink-500">{step.confirmBody}</p>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" size="lg" onClick={() => setConfirmOpen(false)} disabled={pending}>
            Not yet
          </Button>
          <Button
            size="lg"
            disabled={pending}
            onClick={() => run(() => updateDeliveryStatusAction(deliveryId, step.to), () => setConfirmOpen(false))}
          >
            {pending ? <Spinner /> : <Check className="size-5" />} Yes
          </Button>
        </div>
      </Dialog>
    </>
  );
}
