import type { UserRole } from "@/types/database";

/** Where each role lands after signing in. One app, one area per role. */
export const ROLE_HOME: Record<UserRole, string> = {
  customer: "/customer",
  chef: "/chef",
  rider: "/rider",
  admin: "/admin",
};

/** URL prefixes that require a signed in user (checked in proxy.ts). */
export const PROTECTED_PREFIXES = ["/customer", "/chef", "/rider", "/admin", "/dashboard"];

/** Roles a person may pick when signing up. Admin is granted manually. */
export const SIGNUP_ROLES = ["customer", "chef", "rider"] as const;
export type SignupRole = (typeof SIGNUP_ROLES)[number];

export const ROLE_LABEL: Record<UserRole, string> = {
  customer: "Customer",
  chef: "Chef",
  rider: "Rider",
  admin: "Admin",
};

/** Only allow internal redirects like "/rider/history", never "//evil.com". */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string") return null;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
