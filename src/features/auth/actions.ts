"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME, SIGNUP_ROLES, safeNextPath } from "@/lib/auth/roles";

export type AuthFormState = {
  error?: string;
  success?: string;
  fieldErrors?: Partial<Record<string, string>>;
  values?: Record<string, string>;
};

const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = { email: String(formData.get("email") ?? "").trim(), password: String(formData.get("password") ?? "") };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: flatten(parsed.error), values: { email: raw.email } };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error || !data.user) {
    const message = error?.message.toLowerCase().includes("email not confirmed")
      ? "Please confirm your email first. Check your inbox for the link."
      : "Incorrect email or password.";
    return { error: message, values: { email: raw.email } };
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  const next = safeNextPath(formData.get("next"));
  const home = profile ? ROLE_HOME[profile.role] : "/dashboard";

  // Only follow ?next= if it points inside this user's own area.
  redirect(next && next.startsWith(home) ? next : home);
}

const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+\d\s()]*$/, "Use digits, spaces and + only.")
    .optional(),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
  role: z.enum(SIGNUP_ROLES, "Choose how you will use Plateful."),
});

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const raw = {
    fullName: String(formData.get("fullName") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    role: String(formData.get("role") ?? ""),
  };
  const parsed = signupSchema.safeParse(raw);
  const values = { fullName: raw.fullName, phone: raw.phone, email: raw.email, role: raw.role };
  if (!parsed.success) {
    return { fieldErrors: flatten(parsed.error), values };
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Read by the handle_new_user() trigger to create the profile.
      data: { full_name: parsed.data.fullName, phone: parsed.data.phone || null, role: parsed.data.role },
      emailRedirectTo: `${origin}/auth/confirm?next=/dashboard`,
    },
  });

  if (error) {
    return { error: error.message, values };
  }

  // If email confirmation is turned off in Supabase, the user is signed in now.
  if (data.session) {
    redirect(ROLE_HOME[parsed.data.role]);
  }

  return {
    success: "Account created. Check your email and tap the confirmation link to sign in.",
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

function flatten(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
