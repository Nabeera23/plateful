import type { Metadata } from "next";
import { SignupForm } from "@/features/auth/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Join Plateful</h1>
      <p className="mt-1 mb-6 text-ink-500">One account for customers, chefs and riders.</p>
      <SignupForm />
    </>
  );
}
