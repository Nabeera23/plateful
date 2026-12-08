import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME } from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

/**
 * Data Access Layer for authentication.
 * Every page and server action asks this file "who is the user and what is
 * their role?" so the check lives in one place.
 */

export type CurrentUser = {
  id: string;
  email: string | null;
  role: UserRole;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
};

/** The signed in user with their profile, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone, avatar_url")
    .eq("id", claims.sub)
    .maybeSingle();

  if (!profile) return null;

  return {
    id: profile.id,
    email: typeof claims.email === "string" ? claims.email : null,
    role: profile.role,
    fullName: profile.full_name,
    phone: profile.phone,
    avatarUrl: profile.avatar_url,
  };
});

/**
 * Use at the top of a protected page. Signed out users go to /login,
 * users with a different role go to their own home.
 */
export async function requireRole(role: UserRole): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== role) redirect(ROLE_HOME[user.role]);
  return user;
}

/** Same check for Server Actions: returns null instead of redirecting. */
export async function getUserWithRole(role: UserRole): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && user.role === role ? user : null;
}
