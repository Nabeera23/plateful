import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth/auth-forms";
import { safeNextPath } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <p className="mt-1 mb-6 text-ink-500">Sign in to continue to Plateful.</p>
      {/* searchParams is request data, so the form streams in behind Suspense. */}
      <Suspense fallback={<LoginForm />}>
        <LoginFormWithNext searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginFormWithNext({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <LoginForm next={safeNextPath(next) ?? undefined} />;
}
