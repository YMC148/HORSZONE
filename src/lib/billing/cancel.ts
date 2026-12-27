import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { billingConfigured, getStripe } from "@/lib/stripe";

/** Cancels the company's Stripe subscription immediately (account closed). Never throws. */
export async function cancelCompanySubscription(admin: SupabaseClient<Database>, companyId: string): Promise<void> {
  const { data } = await admin.from("subscriptions").select("stripe_subscription_id, status").eq("company_id", companyId).maybeSingle();
  if (!data?.stripe_subscription_id || data.status === "canceled") return;
  if (billingConfigured()) {
    try {
      await getStripe().subscriptions.cancel(data.stripe_subscription_id);
    } catch (error) {
      console.error("stripe cancel failed", companyId, error);
    }
  }
  await admin.from("subscriptions").update({ status: "canceled", cancel_at_period_end: false, updated_at: new Date().toISOString() }).eq("company_id", companyId);
}
