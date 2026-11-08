"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { subscribeWithSession } from "@/lib/supabase/realtime";

type Table = "appointments" | "messages" | "jobs" | "notifications";

/**
 * Re-renders the current server page when rows change in Postgres.
 * Realtime applies RLS, so a user only gets events for rows they may see.
 */
export function LiveRefresh({ table, filter, channel }: { table: Table; filter?: string; channel: string }) {
  const router = useRouter();
  const routerRef = useRef(router);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  useEffect(() => {
    // Unique topic per mount: re-subscribing under the same name while the old one is leaving can be refused.
    const unsubscribe = subscribeWithSession((supabase) =>
      supabase
        .channel(`${channel}-${crypto.randomUUID().slice(0, 8)}`)
        .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, () => {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => routerRef.current.refresh(), 300);
        }),
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
      unsubscribe();
    };
  }, [table, filter, channel]);

  return null;
}
