import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type Admin = SupabaseClient<Database>;
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Insert"];
type InvoiceRow = Database["public"]["Tables"]["subscription_invoices"]["Insert"];

const KNOWN_STATUSES = new Set([
  "active", "trialing", "past_due", "canceled", "incomplete", "incomplete_expired", "unpaid", "paused",
]);

const iso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

/** Maps a Stripe subscription onto our `subscriptions` row (company resolved separately). */
export function subscriptionToRow(sub: Stripe.Subscription, companyId: string): SubscriptionRow {
  const items = sub.items?.data ?? [];
  const periodEnd = items.length ? Math.max(...items.map((it) => it.current_period_end ?? 0)) : null;
  const price = items.reduce((sum, it) => sum + (it.price?.unit_amount ?? 0) * (it.quantity ?? 1), 0);
  return {
    company_id: companyId,
    status: KNOWN_STATUSES.has(sub.status) ? sub.status : "incomplete",
    current_period_end: iso(periodEnd),
    cancel_at_period_end: sub.cancel_at_period_end ?? false,
    trial_end: iso(sub.trial_end),
    price_cents: items.length ? price : null,
    stripe_customer_id: idOf(sub.customer),
    stripe_subscription_id: sub.id,
    updated_at: new Date().toISOString(),
  };
}

/** Maps a Stripe invoice onto our `subscription_invoices` row. */
export function invoiceToRow(inv: Stripe.Invoice, companyId: string): InvoiceRow {
  return {
    id: inv.id!,
    company_id: companyId,
    number: inv.number ?? null,
    status: inv.status ?? "draft",
    amount_cents: inv.status === "paid" ? inv.amount_paid : inv.amount_due,
    currency: inv.currency ?? "eur",
    period_start: iso(inv.lines?.data?.[0]?.period?.start ?? inv.period_start),
    period_end: iso(inv.lines?.data?.[0]?.period?.end ?? inv.period_end),
    hosted_url: inv.hosted_invoice_url ?? null,
    pdf_url: inv.invoice_pdf ?? null,
    created_at: iso(inv.created) ?? new Date().toISOString(),
  };
}

/** Finds our company for a Stripe object: metadata first, then known customer / subscription ids. */
async function resolveCompany(
  admin: Admin,
  hints: { metadataCompanyId?: string | null; customerId?: string | null; subscriptionId?: string | null },
): Promise<string | null> {
  if (hints.metadataCompanyId) {
    const { data } = await admin.from("companies").select("id").eq("id", hints.metadataCompanyId).maybeSingle();
    if (data) return data.id;
  }
  if (hints.subscriptionId) {
    const { data } = await admin.from("subscriptions").select("company_id").eq("stripe_subscription_id", hints.subscriptionId).maybeSingle();
    if (data) return data.company_id;
  }
  if (hints.customerId) {
    const { data } = await admin.from("subscriptions").select("company_id").eq("stripe_customer_id", hints.customerId).maybeSingle();
    if (data) return data.company_id;
  }
  return null;
}

export type SyncResult = { handled: boolean; duplicate?: boolean; companyId?: string | null };

/**
 * Applies one verified Stripe webhook event to the database. Idempotent:
 * an event id is recorded only after it was applied, and skipped when seen again.
 */
export async function applyStripeEvent(admin: Admin, event: Stripe.Event): Promise<SyncResult> {
  const { data: seen } = await admin.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seen) return { handled: true, duplicate: true };

  let companyId: string | null = null;
  let handled = true;

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription") { handled = false; break; }
      companyId = await resolveCompany(admin, { metadataCompanyId: session.client_reference_id ?? session.metadata?.company_id });
      if (!companyId) break;
      const ids = { stripe_customer_id: idOf(session.customer), stripe_subscription_id: idOf(session.subscription) };
      const { data: existing } = await admin.from("subscriptions").select("company_id").eq("company_id", companyId).maybeSingle();
      const { error } = existing
        ? await admin.from("subscriptions").update({ ...ids, updated_at: new Date().toISOString() }).eq("company_id", companyId)
        : await admin.from("subscriptions").insert({ company_id: companyId, status: "incomplete", ...ids });
      if (error) throw error;
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      const sub = event.data.object;
      companyId = await resolveCompany(admin, {
        metadataCompanyId: sub.metadata?.company_id,
        subscriptionId: sub.id,
        customerId: idOf(sub.customer),
      });
      if (!companyId) break;
      // A company keeps a single row: ignore events about an older subscription it replaced.
      const { data: current } = await admin.from("subscriptions").select("stripe_subscription_id, status").eq("company_id", companyId).maybeSingle();
      const replaced = current?.stripe_subscription_id && current.stripe_subscription_id !== sub.id
        && ["active", "trialing", "past_due"].includes(current.status) && sub.status === "canceled";
      if (replaced) break;
      const { error } = await admin.from("subscriptions").upsert(subscriptionToRow(sub, companyId), { onConflict: "company_id" });
      if (error) throw error;
      break;
    }
    case "invoice.created":
    case "invoice.finalized":
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.voided":
    case "invoice.marked_uncollectible": {
      const inv = event.data.object;
      const details = inv.parent?.subscription_details;
      companyId = await resolveCompany(admin, {
        metadataCompanyId: details?.metadata?.company_id ?? inv.metadata?.company_id,
        subscriptionId: idOf(details?.subscription),
        customerId: idOf(inv.customer),
      });
      if (!companyId || !inv.id) break;
      const { error } = await admin.from("subscription_invoices").upsert(invoiceToRow(inv, companyId), { onConflict: "id" });
      if (error) throw error;
      break;
    }
    default:
      handled = false;
  }

  const { error } = await admin.from("stripe_events").insert({ id: event.id, type: event.type });
  if (error && error.code !== "23505") throw error;
  return { handled, companyId };
}
