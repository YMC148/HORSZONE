import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Button, Card, Field, PageTitle, inputClass } from "@/components/ui";
import { updateSettingsAction } from "../actions";
import { Flash } from "../flash";

export const metadata: Metadata = { title: "Réglages · Admin" };

export default async function SettingsPage({ searchParams }: PageProps<"/admin/reglages">) {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("key, value");
  const get = (k: string) => data?.find((s) => s.key === k)?.value;
  const free = get("launch_free_mode") === true;
  const price = Number(get("subscription_price_cents") ?? 0) / 100;

  return (
    <div className="flex flex-col gap-4">
      <Flash searchParams={searchParams} />
      <PageTitle sub="Pris en compte immédiatement, sans redéploiement.">Réglages</PageTitle>
      <form action={updateSettingsAction} className="flex flex-col gap-4">
        <Card>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-semibold">Mode lancement gratuit</span>
              <span className="text-sm text-muted">Activé : pas besoin d&apos;abonnement pour prendre des RDV et des chantiers.</span>
              <span className="mt-1 block text-sm text-warning">
                Ne le désactive pas tant que l&apos;abonnement Stripe n&apos;est pas branché : plus personne ne pourrait prendre de RDV
                ni de chantier.
              </span>
            </span>
            <input type="checkbox" name="launch_free_mode" defaultChecked={free} className="size-7 accent-[var(--brand)]" />
          </label>
        </Card>
        <Field label="Prix de l'abonnement mensuel (€ TTC)" htmlFor="price" hint="Servira quand l'abonnement Stripe sera branché.">
          <input id="price" name="subscription_price" inputMode="decimal" defaultValue={price} className={inputClass} />
        </Field>
        <Field
          label="Version des CGU en vigueur"
          htmlFor="terms"
          hint="Change-la quand les CGU changent : chaque utilisateur devra les accepter à nouveau."
        >
          <input id="terms" name="terms_version" defaultValue={String(get("terms_version") ?? "")} className={inputClass} />
        </Field>
        <Button type="submit">Enregistrer</Button>
      </form>
    </div>
  );
}
