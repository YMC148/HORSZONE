import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/server";

let configured = false;
function configure(): boolean {
  if (configured) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:contact@horszone.fr", pub, priv);
  configured = true;
  return true;
}

/**
 * Sends pending notifications as web push, then marks them sent/skipped.
 * Safe to call often and concurrently: rows are claimed by updating their status first.
 */
export async function dispatchPendingPush(limit = 500): Promise<{ sent: number; skipped: number }> {
  const db = createAdminClient();
  const { data: pending } = await db
    .from("notifications")
    .select("id, user_id, title, body, url")
    .eq("push_status", "pending")
    .order("id")
    .limit(limit);
  if (!pending?.length) return { sent: 0, skipped: 0 };

  // Claim the batch so a parallel dispatch does not send twice.
  const { data: claimed } = await db
    .from("notifications")
    .update({ push_status: "sent" })
    .in("id", pending.map((n) => n.id))
    .eq("push_status", "pending")
    .select("id, user_id, title, body, url");
  if (!claimed?.length) return { sent: 0, skipped: 0 };

  if (!configure()) {
    await db.from("notifications").update({ push_status: "skipped" }).in("id", claimed.map((n) => n.id));
    return { sent: 0, skipped: claimed.length };
  }

  const userIds = [...new Set(claimed.map((n) => n.user_id))];
  const { data: subs } = await db.from("push_subscriptions").select("id, user_id, endpoint, p256dh, auth").in("user_id", userIds);
  const byUser = new Map<string, NonNullable<typeof subs>>();
  for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  let sent = 0;
  const skippedIds: number[] = [];
  const dead: number[] = [];
  await Promise.all(
    claimed.map(async (n) => {
      const targets = byUser.get(n.user_id) ?? [];
      if (!targets.length) return skippedIds.push(n.id);
      const payload = JSON.stringify({ title: n.title, body: n.body, url: n.url });
      await Promise.all(
        targets.map(async (s) => {
          try {
            await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600, urgency: "high" });
            sent++;
          } catch (e) {
            const code = (e as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) dead.push(s.id); // subscription expired or revoked
          }
        }),
      );
    }),
  );
  if (skippedIds.length) await db.from("notifications").update({ push_status: "skipped" }).in("id", skippedIds);
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
  return { sent, skipped: skippedIds.length };
}
