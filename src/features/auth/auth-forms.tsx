"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Bike, ChefHat, Salad } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormMessage, Input } from "@/components/ui/form";
import { Spinner } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { signIn, signUp, type AuthFormState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signIn, {});

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.values?.email}
          aria-invalid={Boolean(state.fieldErrors?.email)}
          required
        />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(state.fieldErrors?.password)}
          required
        />
      </Field>
      <Button type="submit" size="lg" disabled={pending} className="mt-2 w-full">
        {pending ? <Spinner /> : null}
        {pending ? "Signing in" : "Sign in"}
      </Button>
      <p className="text-center text-sm text-ink-500">
        New to Plateful?{" "}
        <Link href="/signup" className="font-semibold text-forest-700 underline underline-offset-4">
          Create an account
        </Link>
      </p>
    </form>
  );
}

const roleOptions = [
  { value: "customer", label: "Customer", body: "Order homemade meals", icon: Salad },
  { value: "chef", label: "Chef", body: "Cook and sell meals", icon: ChefHat },
  { value: "rider", label: "Rider", body: "Deliver orders", icon: Bike },
] as const;

export function SignupForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUp, {});
  const [role, setRole] = useState(state.values?.role ?? "customer");

  if (state.success) {
    return (
      <div className="flex flex-col gap-4">
        <FormMessage tone="success">{state.success}</FormMessage>
        <Link href="/login" className="text-center text-sm font-semibold text-forest-700 underline underline-offset-4">
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-semibold text-ink-700">I want to join as</legend>
        <div className="grid grid-cols-3 gap-2">
          {roleOptions.map(({ value, label, body, icon: Icon }) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-center transition-colors",
                role === value
                  ? "border-forest-700 bg-sage-100 text-forest-800"
                  : "border-cream-300 bg-white text-ink-700 hover:bg-cream-100",
              )}
            >
              <input
                type="radio"
                name="role"
                value={value}
                checked={role === value}
                onChange={() => setRole(value)}
                className="sr-only"
              />
              <Icon className="size-5" />
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-xs text-ink-500">{body}</span>
            </label>
          ))}
        </div>
        {state.fieldErrors?.role ? <p className="text-sm text-clay-600">{state.fieldErrors.role}</p> : null}
      </fieldset>

      <Field label="Full name" htmlFor="fullName" error={state.fieldErrors?.fullName}>
        <Input id="fullName" name="fullName" autoComplete="name" defaultValue={state.values?.fullName} required />
      </Field>
      <Field label="Phone (optional)" htmlFor="phone" error={state.fieldErrors?.phone}>
        <Input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          placeholder="+92 300 1234567"
          defaultValue={state.values?.phone}
        />
      </Field>
      <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.values?.email}
          required
        />
      </Field>
      <Field label="Password" htmlFor="password" error={state.fieldErrors?.password} hint="At least 8 characters.">
        <Input id="password" name="password" type="password" autoComplete="new-password" required />
      </Field>

      <Button type="submit" size="lg" disabled={pending} className="mt-2 w-full">
        {pending ? <Spinner /> : null}
        {pending ? "Creating account" : "Create account"}
      </Button>
      <p className="text-center text-sm text-ink-500">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-forest-700 underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </form>
  );
}
