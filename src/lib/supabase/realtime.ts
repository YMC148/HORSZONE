import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "./client";

/**
 * Subscribes to Postgres changes once the user's session is loaded.
 * Joining before that would use the anonymous role: Realtime then refuses filtered
 * subscriptions ("invalid column for filter") and RLS hides every row.
 */
export function subscribeWithSession(build: (client: ReturnType<typeof createClient>) => RealtimeChannel): () => void {
  const supabase = createClient();
  let channel: RealtimeChannel | null = null;
  let cancelled = false;
  supabase.auth.getSession().then(({ data }) => {
    if (cancelled) return;
    if (data.session) supabase.realtime.setAuth(data.session.access_token);
    channel = build(supabase).subscribe();
  });
  return () => {
    cancelled = true;
    if (channel) supabase.removeChannel(channel);
  };
}
