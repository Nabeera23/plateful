"use client";

import { useFormStatus } from "react-dom";
import { LogOut } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { signOut } from "./actions";

function SubmitButton({ full }: { full: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClasses("outline", full ? "lg" : "sm", full ? "w-full text-clay-600" : "")}
    >
      {pending ? <Spinner /> : <LogOut className="size-4" />}
      {pending ? "Signing out" : "Sign out"}
    </button>
  );
}

export function SignOutButton({ full = false }: { full?: boolean }) {
  return (
    <form action={signOut}>
      <SubmitButton full={full} />
    </form>
  );
}
