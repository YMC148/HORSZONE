import type { Metadata } from "next";
import { nowMs } from "@/lib/domain/time";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { AppointmentCard } from "@/components/appointment-card";
import { LiveRefresh } from "@/components/live-refresh";
import { ButtonLink, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Mes RDV" };

const SELECT = "id, starts_at, city, department, product, housing_type, commission, status, publisher:companies!appointments_company_id_fkey(name, status)";

export default async function MyAppointments({ searchParams }: PageProps<"/rdv/mes">) {
  const viewer = await requireMember();
  const { vue } = await searchParams;
  const tab = vue === "publies" ? "publies" : "pris";
  const supabase = await createClient();
  const canPublish = viewer.company.type === "regie" || viewer.company.type === "commercial";

  const { data } = await supabase
    .from("appointments")
    .select(SELECT)
    .eq(tab === "pris" ? "claimed_by_company" : "company_id", viewer.company.id)
    .order("starts_at", { ascending: false })
    .limit(100);

  const now = nowMs();
  const upcoming = (data ?? []).filter((a) => new Date(a.starts_at).getTime() > now).reverse();
  const past = (data ?? []).filter((a) => new Date(a.starts_at).getTime() <= now);

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh table="appointments" channel="mine" />
      <Link href="/rdv" className="text-muted underline">← Tous les RDV</Link>
      <PageTitle>Mes RDV</PageTitle>
      <nav className="grid grid-cols-2 gap-2" aria-label="Onglets">
        <Link href="/rdv/mes?vue=pris" aria-current={tab === "pris" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "pris" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Pris</Link>
        <Link href="/rdv/mes?vue=publies" aria-current={tab === "publies" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "publies" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Publiés</Link>
      </nav>

      {upcoming.length + past.length === 0 ? (
        <EmptyState
          title={tab === "pris" ? "Tu n'as pas encore pris de RDV." : "Tu n'as pas encore publié de RDV."}
          action={tab === "publies" && canPublish ? <ButtonLink href="/publier">Publier un RDV</ButtonLink> : <ButtonLink href="/rdv" variant="secondary">Voir les RDV disponibles</ButtonLink>}
        />
      ) : null}

      {upcoming.length ? <h2 className="text-lg font-bold">À venir</h2> : null}
      <ul className="flex flex-col gap-3">
        {upcoming.map((a) => <li key={a.id}><AppointmentCard a={a} showStatus /></li>)}
      </ul>
      {past.length ? <h2 className="text-lg font-bold">Passés</h2> : null}
      <ul className="flex flex-col gap-3">
        {past.map((a) => <li key={a.id}><AppointmentCard a={a} showStatus /></li>)}
      </ul>
    </div>
  );
}
