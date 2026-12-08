"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getUserWithRole } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { friendlyDbError } from "@/lib/utils";

/**
 * Server Actions for riders. Each one:
 *   1. checks the caller is a signed in rider (never trust the browser),
 *   2. validates the input with zod,
 *   3. calls a database function that re-checks ownership and the status rule,
 *   4. refreshes the page so the new state shows immediately.
 */

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const NOT_ALLOWED: ActionResult = { ok: false, error: "Please sign in as a rider to do this." };
const deliveryId = z.uuid("Invalid delivery.");

export async function acceptDeliveryAction(id: string): Promise<ActionResult> {
  if (!(await getUserWithRole("rider"))) return NOT_ALLOWED;
  const parsed = deliveryId.safeParse(id);
  if (!parsed.success) return { ok: false, error: "Invalid delivery." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_accept_delivery", { p_delivery_id: parsed.data });
  if (error) return { ok: false, error: friendlyDbError(error) };

  refresh();
  return { ok: true, message: "Delivery accepted. Head to the kitchen for pickup." };
}

const declineSchema = z.object({
  id: deliveryId,
  reason: z.string().trim().max(300, "Keep the reason under 300 characters.").optional(),
});

export async function declineDeliveryAction(id: string, reason?: string): Promise<ActionResult> {
  if (!(await getUserWithRole("rider"))) return NOT_ALLOWED;
  const parsed = declineSchema.safeParse({ id, reason });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_decline_delivery", {
    p_delivery_id: parsed.data.id,
    p_reason: parsed.data.reason || null,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };

  refresh();
  return { ok: true, message: "Delivery declined. It has gone back to dispatch." };
}

const statusSchema = z.object({
  id: deliveryId,
  status: z.enum(["picked_up", "out_for_delivery", "delivered"]),
});

const STATUS_MESSAGES = {
  picked_up: "Pickup confirmed. Drive safe!",
  out_for_delivery: "You are on the way. The customer has been updated.",
  delivered: "Delivered! Great work.",
} as const;

export async function updateDeliveryStatusAction(id: string, status: string): Promise<ActionResult> {
  if (!(await getUserWithRole("rider"))) return NOT_ALLOWED;
  const parsed = statusSchema.safeParse({ id, status });
  if (!parsed.success) return { ok: false, error: "That status change is not allowed." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_update_delivery_status", {
    p_delivery_id: parsed.data.id,
    p_status: parsed.data.status,
  });
  if (error) return { ok: false, error: friendlyDbError(error) };

  refresh();
  return { ok: true, message: STATUS_MESSAGES[parsed.data.status] };
}

export async function setOnlineAction(online: boolean): Promise<ActionResult> {
  if (!(await getUserWithRole("rider"))) return NOT_ALLOWED;
  if (typeof online !== "boolean") return { ok: false, error: "Invalid input." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("rider_set_online", { p_online: online });
  if (error) return { ok: false, error: friendlyDbError(error) };

  refresh();
  return { ok: true, message: online ? "You are online and can receive deliveries." : "You are offline." };
}

// ---------------------------------------------------------------- profile

export type ProfileFormState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  phone: z.string().trim().max(30).regex(/^[+\d\s()]*$/, "Use digits, spaces and + only."),
  vehicleType: z.enum(["", "bicycle", "motorbike", "scooter", "car"]),
  vehicleNumber: z.string().trim().max(20, "Too long."),
  city: z.string().trim().max(80, "Too long."),
});

export async function updateProfileAction(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const user = await getUserWithRole("rider");
  if (!user) return { error: "Please sign in as a rider." };

  const parsed = profileSchema.safeParse({
    fullName: formData.get("fullName") ?? "",
    phone: formData.get("phone") ?? "",
    vehicleType: formData.get("vehicleType") ?? "",
    vehicleNumber: formData.get("vehicleNumber") ?? "",
    city: formData.get("city") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const [profileResult, riderResult] = await Promise.all([
    supabase.from("profiles").update({ full_name: d.fullName, phone: d.phone || null }).eq("id", user.id),
    supabase
      .from("rider_profiles")
      .update({ vehicle_type: d.vehicleType || null, vehicle_number: d.vehicleNumber || null, city: d.city || null })
      .eq("rider_id", user.id),
  ]);

  if (profileResult.error || riderResult.error) {
    return { error: "Could not save your profile. Please try again." };
  }

  refresh();
  return { ok: true, message: "Profile saved." };
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadAvatarAction(formData: FormData): Promise<ActionResult> {
  const user = await getUserWithRole("rider");
  if (!user) return NOT_ALLOWED;

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo first." };
  const ext = AVATAR_TYPES[file.type];
  if (!ext) return { ok: false, error: "Use a JPG, PNG or WEBP image." };
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, error: "Photo must be 2 MB or smaller." };

  const supabase = await createClient();
  // Files live in avatars/<user id>/..., which storage policies restrict to the owner.
  const path = `${user.id}/avatar-${Date.now()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (uploadError) return { ok: false, error: "Upload failed. Please try a different photo." };

  const { data: publicUrl } = supabase.storage.from("avatars").getPublicUrl(path);
  const { error } = await supabase.from("profiles").update({ avatar_url: publicUrl.publicUrl }).eq("id", user.id);
  if (error) return { ok: false, error: "Could not save your photo." };

  // Tidy up older photos in the user's folder (best effort).
  const { data: files } = await supabase.storage.from("avatars").list(user.id);
  const old = (files ?? []).map((f) => `${user.id}/${f.name}`).filter((p) => p !== path);
  if (old.length) await supabase.storage.from("avatars").remove(old);

  refresh();
  return { ok: true, message: "Profile photo updated." };
}
