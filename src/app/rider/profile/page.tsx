import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { OnlineToggle } from "@/features/rider/components/online-toggle";
import { AvatarUploader, ProfileForm } from "@/features/rider/components/profile-form";
import { getRiderProfile, getRiderStats } from "@/features/rider/queries";
import { requireRole } from "@/lib/auth/dal";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const user = await requireRole("rider");
  const [rider, stats] = await Promise.all([getRiderProfile(user.id), getRiderStats(user.id)]);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col items-center gap-3 pt-2 text-center">
        <AvatarUploader name={user.fullName} src={user.avatarUrl} />
        <div>
          <h1 className="text-3xl font-semibold">{user.fullName || "Rider"}</h1>
          <p className="text-ink-500">{user.email}</p>
        </div>
        <div className="grid w-full max-w-sm grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white p-3 shadow-soft">
            <p className="font-display text-2xl font-semibold text-forest-800">{stats.completed}</p>
            <p className="text-xs font-semibold text-ink-500">Delivered</p>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-soft">
            <p className="font-display text-2xl font-semibold text-forest-800">{stats.pending}</p>
            <p className="text-xs font-semibold text-ink-500">Open now</p>
          </div>
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Availability</CardTitle>
        </CardHeader>
        <CardBody>
          <OnlineToggle isOnline={rider?.is_online ?? false} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contact and vehicle</CardTitle>
        </CardHeader>
        <CardBody>
          <ProfileForm fullName={user.fullName} phone={user.phone} rider={rider} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardBody>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-ink-500">Email</dt>
            <dd className="truncate text-right font-medium">{user.email}</dd>
            <dt className="text-ink-500">Role</dt>
            <dd className="text-right font-medium">Rider</dd>
            <dt className="text-ink-500">Rider since</dt>
            <dd className="text-right font-medium">{formatDate(rider?.created_at)}</dd>
            <dt className="text-ink-500">Total assigned</dt>
            <dd className="text-right font-medium">{stats.total}</dd>
          </dl>
        </CardBody>
      </Card>

      <SignOutButton full />
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col items-center gap-5" aria-busy="true" aria-label="Loading profile">
      <Skeleton className="size-24 rounded-full" />
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
