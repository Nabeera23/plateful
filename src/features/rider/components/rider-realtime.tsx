"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Listens for changes to this rider's deliveries (new assignment, admin
 * reassignment, order cancelled) and refreshes the page data when one
 * happens. Row Level Security means only this rider's rows are delivered.
 */
export function RiderRealtime({ riderId }: { riderId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };

    const channel = supabase
      .channel(`rider-deliveries-${riderId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "deliveries", filter: `rider_id=eq.${riderId}` },
        refreshSoon,
      )
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [riderId, router]);

  return null;
}
