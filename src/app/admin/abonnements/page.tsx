import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { billingConfigured } from "@/lib/stripe";
import { SUBSCRIPTION_STATUS, formatDay, formatEuros } from "@/lib/billing/labels";
import { Badge, Banner, Card, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Abonnements · Admin" };

export default async function AdminSubscriptionsPage() {
  const supabase = await createClient();
  const [{ data: overview }, { data: subs }, { data: invoices }, { data: free }] = await Promise.all([
    supabase.rpc("admin_billing_overview").single(),
    supabase.from("subscriptions").select("*, companies(name)").order("updated_at", { ascending: false }),
    supabase.from("subscription_invoices").select("amount_cents, status, created_at").eq("status", "paid")
      .gte("created_at", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()),
    supabase.from("app_settings").select("value").eq("key", "launch_free_mode").maybeSingle(),
  ]);
  const cashThisMonth = (invoices ?? []).reduce((s, i) => s + i.amount_cents, 0);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Les paiements et factures sont gérés par Stripe ; cette page en est le reflet.">Abonnements</PageTitle>
      {!billingConfigured() ? (
        <Banner tone="wait" title="Stripe n'est pas configuré">
          Ajoute STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET dans Vercel (voir docs/DEPLOIEMENT.md).
        </Banner>
      ) : null}
      {free?.value === true ? (
        <Banner tone="ok" title="Mode lancement gratuit activé">Tout le monde a accès sans abonnement. Modifiable dans Réglages.</Banner>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["Revenu mensuel récurrent", formatEuros(overview?.mrr_cents ?? 0)],
          ["Encaissé ce mois-ci", formatEuros(cashThisMonth)],
          ["Abonnés actifs", String(overview?.active ?? 0)],
          ["En essai", String(overview?.trialing ?? 0)],
          ["Paiement en retard", String(overview?.past_due ?? 0)],
          ["Résiliation programmée", String(overview?.canceling ?? 0)],
        ].map(([label, value]) => (
          <Card key={label}>
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </Card>
        ))}
      </div>

      <ul className="flex flex-col gap-2">
        {(subs ?? []).map((s) => {
          const st = SUBSCRIPTION_STATUS[s.status] ?? SUBSCRIPTION_STATUS.incomplete;
          const name = (s.companies as { name: string } | null)?.name ?? "—";
          return (
            <li key={s.company_id}>
              <Card className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/admin/entreprises/${s.company_id}`} className="block truncate font-semibold underline">{name}</Link>
                  <p className="text-sm text-muted">
                    {formatEuros(s.price_cents)} / mois · {s.cancel_at_period_end ? "fin le" : "renouvellement le"} {formatDay(s.current_period_end)}
                  </p>
                </div>
                <Badge tone={st.tone}>{st.label}</Badge>
              </Card>
            </li>
          );
        })}
        {subs?.length === 0 ? <p className="text-muted">Aucun abonnement pour le moment.</p> : null}
      </ul>
    </div>
  );
}
