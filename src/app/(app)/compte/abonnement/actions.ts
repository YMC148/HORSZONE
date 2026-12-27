"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { billingConfigured, getStripe, siteUrl } from "@/lib/stripe";

const PAGE = "/compte/abonnement";

async function settingNumber(key: string, fallback: number): Promise<number> {
  const { data } = await createAdminClient().from("app_settings").select("value").eq("key", key).maybeSingle();
  const n = Number(data?.value);
  return Number.isFinite(n) ? n : fallback;
}

/** Sends the company owner to Stripe Checkout for the monthly subscription. */
export async function startCheckoutAction() {
  const viewer = await requireMember();
  if (viewer.role !== "owner") redirect(`${PAGE}?erreur=responsable`);
  if (!billingConfigured()) redirect(`${PAGE}?erreur=indisponible`);

  const admin = createAdminClient();
  const { data: current } = await admin
    .from("subscriptions")
    .select("status, stripe_customer_id")
    .eq("company_id", viewer.company.id)
    .maybeSingle();
  if (current && ["active", "trialing", "past_due"].includes(current.status)) redirect(PAGE);

  const priceCents = await settingNumber("subscription_price_cents", 4900);
  const trialDays = await settingNumber("subscription_trial_days", 0);
  const firstSubscription = !current?.stripe_customer_id;
  const taxRate = process.env.STRIPE_TAX_RATE_ID;

  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    locale: "fr",
    client_reference_id: viewer.company.id,
    metadata: { company_id: viewer.company.id },
    ...(current?.stripe_customer_id
      ? { customer: current.stripe_customer_id, customer_update: { name: "auto", address: "auto" } }
      : { customer_email: viewer.email }),
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    allow_promotion_codes: true,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "eur",
          unit_amount: priceCents,
          tax_behavior: "inclusive",
          recurring: { interval: "month" },
          product_data: { name: "Abonnement Hors Zone", description: "Accès aux bourses RDV et chantiers — sans engagement" },
        },
        ...(taxRate ? { tax_rates: [taxRate] } : {}),
      },
    ],
    subscription_data: {
      metadata: { company_id: viewer.company.id, company_name: viewer.company.name, siren: viewer.company.siren },
      ...(firstSubscription && trialDays > 0 ? { trial_period_days: trialDays } : {}),
    },
    success_url: `${siteUrl()}${PAGE}?retour=ok`,
    cancel_url: `${siteUrl()}${PAGE}?retour=annule`,
  });
  redirect(session.url ?? PAGE);
}

/** Opens the Stripe customer portal: card, invoices, cancellation. */
export async function openPortalAction() {
  const viewer = await requireMember();
  if (viewer.role !== "owner") redirect(`${PAGE}?erreur=responsable`);
  if (!billingConfigured()) redirect(`${PAGE}?erreur=indisponible`);
  const { data } = await createAdminClient()
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("company_id", viewer.company.id)
    .maybeSingle();
  if (!data?.stripe_customer_id) redirect(PAGE);
  const portal = await getStripe().billingPortal.sessions.create({
    customer: data.stripe_customer_id,
    locale: "fr",
    return_url: `${siteUrl()}${PAGE}`,
  });
  redirect(portal.url);
}
