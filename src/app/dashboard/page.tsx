import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_HOME } from "@/lib/auth/roles";
import { Spinner } from "@/components/ui/misc";

/** /dashboard sends each user to the home page for their role. */
export default function DashboardRedirect() {
  return (
    <main className="flex min-h-dvh items-center justify-center text-forest-700">
      <Suspense fallback={<Spinner className="size-6" />}>
        <RoleRedirect />
      </Suspense>
    </main>
  );
}

async function RoleRedirect() {
  const user = await getCurrentUser();
  redirect(user ? ROLE_HOME[user.role] : "/login");
  return null;
}
