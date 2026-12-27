"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/session";

export async function markAllReadAction() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", viewer.userId).is("read_at", null);
  revalidatePath("/", "layout");
}

const subSchema = z.object({
  endpoint: z.url().startsWith("https://"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

export async function savePushSubscriptionAction(sub: unknown, userAgent: string) {
  const viewer = await requireViewer();
  const parsed = subSchema.safeParse(sub);
  if (!parsed.success) return { error: "Abonnement aux notifications invalide." };
  const supabase = await createClient();
  // Same device re-subscribing: replace the previous row.
  await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: viewer.userId,
    endpoint: parsed.data.endpoint,
    p256dh: parsed.data.keys.p256dh,
    auth: parsed.data.keys.auth,
    user_agent: userAgent.slice(0, 200),
  });
  if (error) return { error: "Impossible d'activer les notifications. Réessaie." };
  return { ok: true };
}

export async function removePushSubscriptionAction(endpoint: string) {
  await requireViewer();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function setNewListingAlertsAction(enabled: boolean) {
  const viewer = await requireViewer();
  const supabase = await createClient();
  await supabase.from("profiles").update({ notify_new_listings: enabled }).eq("id", viewer.userId);
  revalidatePath("/compte");
  return { ok: true };
}

export async function setEmailAlertsAction(enabled: boolean) {
  const viewer = await requireViewer();
  const supabase = await createClient();
  await supabase.from("profiles").update({ notify_email: enabled }).eq("id", viewer.userId);
  revalidatePath("/compte");
  return { ok: true };
}
