"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { assignDeliveryAction, type AssignState } from "./actions";

export function AssignForm({
  deliveryId,
  currentRiderId,
  riders,
}: {
  deliveryId: string;
  currentRiderId: string | null;
  riders: { id: string; name: string; online: boolean }[];
}) {
  const [state, action, pending] = useActionState<AssignState, FormData>(assignDeliveryAction, {});
  const toast = useToast();

  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    if (state.error) toast.error(state.error);
  }, [state, toast]);

  return (
    <form action={action} className="flex gap-2">
      <input type="hidden" name="deliveryId" value={deliveryId} />
      <Select name="riderId" defaultValue={currentRiderId ?? ""} className="h-10 text-sm" aria-label="Rider">
        <option value="" disabled>
          Choose rider
        </option>
        {riders.map((rider) => (
          <option key={rider.id} value={rider.id}>
            {rider.name} {rider.online ? "(online)" : "(offline)"}
          </option>
        ))}
      </Select>
      <Button type="submit" size="sm" className="h-10" disabled={pending}>
        {pending ? <Spinner /> : null} Assign
      </Button>
    </form>
  );
}
