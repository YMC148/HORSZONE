import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { buildDigest, isListing } from "./digest";

export type Mail = { to: string; subject: string; html: string; text: string };
export type Sender = (mail: Mail) => Promise<boolean>;

/** Minimum gap between two listing digests for the same user (important events are not delayed). */
export const DIGEST_GAP_MINUTES = 10;

/**
 * Sends pending e-mail notifications, grouped into one message per user.
 * Listings wait until DIGEST_GAP_MINUTES after the user's previous e-mail, so a burst becomes one digest.
 */
export async function dispatchPendingEmail(
  db: SupabaseClient<Database>,
  send: Sender,
  site: string,
  now = new Date(),
): Promise<{ sent: number; deferred: number; skipped: number }> {
  // Stale alerts are not worth sending anymore.
  const stale = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  await db.from("notifications").update({ email_status: "skipped" }).eq("email_status", "pending").lt("created_at", stale);

  const { data: pending } = await db
    .from("notifications")
    .select("id, user_id, kind, title, body, url")
    .eq("email_status", "pending")
    .order("id")
    .limit(2000);
  if (!pending?.length) return { sent: 0, deferred: 0, skipped: 0 };

  const userIds = [...new Set(pending.map((n) => n.user_id))];
  const { data: profiles } = await db.from("profiles").select("id, email, last_email_at").in("id", userIds);
  const gapStart = now.getTime() - DIGEST_GAP_MINUTES * 60_000;

  let sent = 0, deferred = 0, skipped = 0;
  for (const userId of userIds) {
    const items = pending.filter((n) => n.user_id === userId);
    const profile = profiles?.find((p) => p.id === userId);
    if (!profile?.email) {
      await db.from("notifications").update({ email_status: "skipped" }).in("id", items.map((i) => i.id));
      skipped += items.length;
      continue;
    }
    const urgent = items.some((i) => !isListing(i.kind));
    const recent = profile.last_email_at && new Date(profile.last_email_at).getTime() > gapStart;
    if (recent && !urgent) {
      deferred += items.length;
      continue;
    }
    // Claim first so a concurrent run does not send the same items.
    const { data: claimed } = await db
      .from("notifications")
      .update({ email_status: "sent" })
      .in("id", items.map((i) => i.id))
      .eq("email_status", "pending")
      .select("id, kind, title, body, url");
    if (!claimed?.length) continue;
    const ok = await send({ to: profile.email, ...buildDigest(claimed, site) }).catch(() => false);
    if (ok) {
      sent++;
      await db.from("profiles").update({ last_email_at: now.toISOString() }).eq("id", userId);
    } else {
      await db.from("notifications").update({ email_status: "pending" }).in("id", claimed.map((c) => c.id));
    }
  }
  return { sent, deferred, skipped };
}
