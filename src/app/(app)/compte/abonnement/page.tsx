import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { billingConfigured } from "@/lib/stripe";
import { INVOICE_STATUS, SUBSCRIPTION_STATUS, formatDay, formatEuros } from "@/lib/billing/labels";
import { Badge, Banner, Button, ButtonLink, Card, PageTitle } from "@/components/ui";
import { openPortalAction, startCheckoutAction } from "./actions";

export const metadata: Metadata = { title: "Mon abonnement" };

const ERRORS: Record<string, string> = {
  responsable: "Seul le responsable de l'entreprise peut gérer l'abonnement.",
  indisponible: "Le paiement en ligne n'est pas encore ouvert. Réessaie bientôt.",
};

export default async function SubscriptionPage({ searchParams }: PageProps<"/compte/abonnement">) {
  const viewer = await requireMember();
  const { retour, erreur } = await searchParams;
  const supabase = await createClient();
  const isOwner = viewer.role === "owner";

  const [{ data: sub }, { data: settings }, { data: invoices }] = await Promise.all([
    supabase.from("subscriptions").select("*").eq("company_id", viewer.company.id).maybeSingle(),
    supabase.from("app_settings").select("key, value").in("key", ["launch_free_mode", "subscription_price_cents", "subscription_trial_days"]),
    isOwner
      ? supabase.from("subscription_invoices").select("*").eq("company_id", viewer.company.id).order("created_at", { ascending: false }).limit(24)
      : Promise.resolve({ data: [] }),
  ]);
  const get = (k: string) => settings?.find((s) => s.key === k)?.value;
  const freeMode = get("launch_free_mode") === true;
  const priceCents = Number(get("subscription_price_cents") ?? 0);
  const trialDays = Number(get("subscription_trial_days") ?? 0);
  const live = sub && ["active", "trialing", "past_due"].includes(sub.status);
  const status = sub ? (SUBSCRIPTION_STATUS[sub.status] ?? SUBSCRIPTION_STATUS.incomplete) : null;
  const canPay = billingConfigured();

  return (
    <div className="flex flex-col gap-5">
      <PageTitle sub="Sans engagement, résiliable en 2 clics.">Mon abonnement</PageTitle>

      {retour === "ok" ? (
        <Banner tone="ok" title="Merci ! Paiement reçu.">L&apos;abonnement s&apos;active dans quelques secondes. Recharge la page si besoin.</Banner>
      ) : null}
      {retour === "annule" ? <Banner tone="wait" title="Paiement annulé. Rien n'a été prélevé." /> : null}
      {typeof erreur === "string" && ERRORS[erreur] ? <Banner tone="bad" title={ERRORS[erreur]} /> : null}

      {freeMode ? (
        <Banner tone="ok" title="Hors Zone est gratuit pendant le lancement">
          Tu as accès à tout sans abonnement. On te préviendra avant le passage au payant.
        </Banner>
      ) : null}

      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold">Abonnement Hors Zone</p>
            <p className="text-2xl font-bold text-brand">
              {formatEuros(sub?.price_cents ?? priceCents)} <span className="text-base font-normal text-muted">TTC / mois</span>
            </p>
          </div>
          {status ? <Badge tone={status.tone}>{status.label}</Badge> : <Badge tone="neutral">Pas d&apos;abonnement</Badge>}
        </div>

        <ul className="flex flex-col gap-1 text-muted">
          <li>✓ Prise illimitée de RDV hors zone</li>
          <li>✓ Prise illimitée de chantiers en sous-traitance</li>
          <li>✓ Publication illimitée, discussion, alertes</li>
          <li>✓ Facture mensuelle automatique (PDF)</li>
        </ul>

        {sub && live ? (
          <div className="rounded-xl bg-surface-2 p-3 text-sm">
            {sub.status === "trialing" ? <p>Essai gratuit jusqu&apos;au {formatDay(sub.trial_end)}.</p> : null}
            {sub.cancel_at_period_end ? (
              <p className="text-warning">Résiliation demandée : l&apos;accès s&apos;arrête le {formatDay(sub.current_period_end)}.</p>
            ) : (
              <p>Prochain prélèvement le {formatDay(sub.current_period_end)}.</p>
            )}
            {sub.status === "past_due" ? (
              <p className="mt-1 text-danger">Le dernier paiement a échoué. Mets à jour ta carte pour ne pas perdre l&apos;accès.</p>
            ) : null}
          </div>
        ) : null}

        {!isOwner ? (
          <p className="text-sm text-muted">Seul le responsable de l&apos;entreprise peut gérer l&apos;abonnement.</p>
        ) : !canPay ? (
          <p className="text-sm text-muted">Le paiement en ligne ouvrira bientôt.</p>
        ) : live ? (
          <form action={openPortalAction}>
            <Button type="submit" variant="secondary" className="w-full">
              Gérer mon abonnement
            </Button>
            <p className="mt-2 text-center text-sm text-muted">Changer de carte, télécharger les factures, résilier</p>
          </form>
        ) : (
          <form action={startCheckoutAction} className="flex flex-col gap-2">
            <Button type="submit" className="w-full">
              {!sub?.stripe_customer_id && trialDays > 0 ? `Commencer l'essai gratuit de ${trialDays} jours` : "M'abonner"}
            </Button>
            <p className="text-center text-sm text-muted">Paiement sécurisé par Stripe · carte bancaire ou prélèvement</p>
          </form>
        )}
      </Card>

      {isOwner ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Factures</h2>
          {invoices && invoices.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {invoices.map((inv) => (
                <li key={inv.id}>
                  <Card className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{formatEuros(inv.amount_cents)}</p>
                      <p className="text-sm text-muted">{formatDay(inv.period_start ?? inv.created_at)}</p>
                      {inv.number ? <p className="break-all text-sm text-muted">N° {inv.number}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={inv.status === "paid" ? "ok" : inv.status === "open" ? "wait" : "neutral"}>
                        {INVOICE_STATUS[inv.status] ?? inv.status}
                      </Badge>
                      {inv.pdf_url || inv.hosted_url ? (
                        <a className="underline" href={inv.pdf_url ?? inv.hosted_url ?? "#"} target="_blank" rel="noreferrer">
                          PDF
                        </a>
                      ) : null}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">Aucune facture pour le moment.</p>
          )}
        </section>
      ) : null}

      <ButtonLink href="/compte" variant="secondary">Retour à mon compte</ButtonLink>
    </div>
  );
}
