import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { JobCard } from "@/components/job-card";
import { LiveRefresh } from "@/components/live-refresh";
import { ButtonLink, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Mes chantiers" };

export default async function MyJobs({ searchParams }: PageProps<"/chantiers/mes">) {
  const viewer = await requireMember();
  const { vue } = await searchParams;
  const isInstaller = viewer.company.type === "installateur";
  const tab = vue === "publies" || (isInstaller && vue !== "pris") ? "publies" : "pris";
  const supabase = await createClient();
  const { data } = await supabase
    .from("jobs")
    .select("id, job_type, power_or_model, city, department, date_from, date_to, duration_days, price_eur, is_aided, aid_types, status, proposed_to, publisher:companies!jobs_company_id_fkey(name, status)")
    .eq(tab === "pris" ? "claimed_by_company" : "company_id", viewer.company.id)
    .order("date_from", { ascending: false })
    .limit(100);

  const active = (data ?? []).filter((j) => ["open", "claimed", "in_progress", "finished"].includes(j.status));
  const closed = (data ?? []).filter((j) => !["open", "claimed", "in_progress", "finished"].includes(j.status));

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh table="jobs" channel="my-jobs" />
      <Link href="/chantiers" className="text-muted underline">← Tous les chantiers</Link>
      <PageTitle>Mes chantiers</PageTitle>
      {isInstaller ? (
        <nav className="grid grid-cols-2 gap-2" aria-label="Onglets">
          <Link href="/chantiers/mes?vue=publies" aria-current={tab === "publies" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "publies" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Publiés</Link>
          <Link href="/chantiers/mes?vue=pris" aria-current={tab === "pris" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "pris" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Pris</Link>
        </nav>
      ) : null}
      {!data?.length ? (
        <EmptyState
          title={tab === "publies" ? "Tu n'as pas encore publié de chantier." : "Tu n'as pas encore pris de chantier."}
          action={tab === "publies" ? <ButtonLink href="/publier">Publier un chantier</ButtonLink> : <ButtonLink href="/chantiers" variant="secondary">Voir les chantiers disponibles</ButtonLink>}
        />
      ) : null}
      {active.length ? <h2 className="text-lg font-bold">En cours</h2> : null}
      <ul className="flex flex-col gap-3">{active.map((j) => <li key={j.id}><JobCard j={j} showStatus /></li>)}</ul>
      {closed.length ? <h2 className="text-lg font-bold">Terminés et archivés</h2> : null}
      <ul className="flex flex-col gap-3">{closed.map((j) => <li key={j.id}><JobCard j={j} showStatus /></li>)}</ul>
    </div>
  );
}
