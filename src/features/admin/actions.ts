"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getUserWithRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export type AssignState = { ok?: boolean; message?: string; error?: string };

const schema = z.object({ deliveryId: z.uuid(), riderId: z.uuid("Choose a rider.") });

/** Admin assigns (or reassigns) a delivery to a rider. */
export async function assignDeliveryAction(_prev: AssignState, formData: FormData): Promise<AssignState> {
  if (!(await getUserWithRole("admin"))) return { error: "Admins only." };

  const parsed = schema.safeParse({ deliveryId: formData.get("deliveryId"), riderId: formData.get("riderId") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_assign_delivery", {
    p_delivery_id: parsed.data.deliveryId,
    p_rider_id: parsed.data.riderId,
  });
  if (error) return { error: error.message };

  refresh();
  return { ok: true, message: "Assigned. The rider will see it right away." };
}
