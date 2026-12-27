import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { ClaimStatus } from "@/components/claim-status";
import { LiveRefresh } from "@/components/live-refresh";
import { JobCard, formatDay } from "@/components/job-card";
import { getReliability, type Reliability } from "@/lib/reliability";
import { ButtonLink, Card, EmptyState } from "@/components/ui";
import { DEPARTMENTS, isValidDepartment } from "@/lib/domain/departments";
import { JOB_TYPES, type JobType } from "@/lib/domain/labels";
import { utcToParisParts, nowMs } from "@/lib/domain/time";
import { AutoSubmit } from "../rdv/auto-submit";

export const metadata: Metadata = { title: "Chantiers" };

export default async function JobsPage({ searchParams }: PageProps<"/chantiers">) {
  const viewer = await requireMember();
  const sp = await searchParams;
  const tab = sp.vue === "equipes" ? "equipes" : "chantiers";
  const dep = typeof sp.dep === "string" && (sp.dep === "tous" || isValidDepartment(sp.dep)) ? sp.dep : "mes";
  const type = typeof sp.type === "string" && sp.type in JOB_TYPES ? (sp.type as JobType) : null;
  const today = utcToParisParts(new Date(nowMs())).date;
  const supabase = await createClient();
  const deps = viewer.departments.length ? viewer.departments : ["__none__"];
  const isInstaller = viewer.company.type === "installateur";

  const link = (patch: Record<string, string>) =>
    `/chantiers?${new URLSearchParams({ vue: tab, dep, ...(type ? { type } : {}), ...("type" in patch || "dep" in patch ? { filtres: "1" } : {}), ...patch }).toString()}`;

  let jobs: Parameters<typeof JobCard>[0]["j"][] = [];
  let reliability = new Map<string, Reliability>();
  let crews: { id: string; department: string; date_from: string; date_to: string; note: string | null; company: { id: string; name: string } | null }[] = [];

  if (tab === "chantiers") {
    let q = supabase
      .from("jobs")
      .select("id, company_id, job_type, power_or_model, city, department, date_from, date_to, duration_days, price_eur, is_aided, aid_types, status, proposed_to, publisher:companies!jobs_company_id_fkey(name, status)")
      .eq("status", "open")
      .gte("date_to", today)
      .order("date_from")
      .limit(100);
    if (dep === "mes") q = q.in("department", deps);
    else if (dep !== "tous") q = q.eq("department", dep);
    if (type) q = q.eq("job_type", type);
    jobs = (await q).data ?? [];
    reliability = await getReliability(jobs.map((j) => j.company_id));
  } else {
    let q = supabase
      .from("crew_availability")
      .select("id, department, date_from, date_to, note, company:companies!crew_availability_company_id_fkey(id, name)")
      .gte("date_to", today)
      .order("date_from")
      .limit(100);
    if (dep === "mes") q = q.in("department", deps);
    else if (dep !== "tous") q = q.eq("department", dep);
    crews = (await q).data ?? [];
  }

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh table="jobs" channel="jobs-feed" />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Chantiers au forfait</h1>
        <Link href="/chantiers/mes" className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold">Mes chantiers</Link>
      </div>

      <nav className="grid grid-cols-2 gap-2" aria-label="Onglets">
        <Link href={link({ vue: "chantiers" })} aria-current={tab === "chantiers" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "chantiers" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Chantiers</Link>
        <Link href={link({ vue: "equipes" })} aria-current={tab === "equipes" ? "page" : undefined} className={`min-h-12 rounded-xl border py-3 text-center font-semibold ${tab === "equipes" ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>Équipes dispo</Link>
      </nav>

      {tab === "chantiers" ? <ClaimStatus viewer={viewer} /> : null}

      <details className="rounded-2xl border border-line bg-surface" open={sp.filtres === "1"}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4">
          <span className="font-semibold">Filtres</span>
          <span className="min-w-0 truncate text-sm text-muted">
            {dep === "mes" ? "Mes départements" : dep === "tous" ? "Toute la France" : `Dép. ${dep}`}
            {tab === "chantiers" ? ` · ${type ? JOB_TYPES[type] : "Toutes poses"}` : ""}
          </span>
        </summary>
        <div className="flex flex-col gap-2 px-4 pb-4">
          <form action="/chantiers" className="flex flex-col gap-2">
            <input type="hidden" name="vue" value={tab} />
            {type ? <input type="hidden" name="type" value={type} /> : null}
            <label htmlFor="dep" className="sr-only">Département</label>
            <select id="dep" name="dep" defaultValue={dep} className="min-h-12 rounded-xl border border-line bg-surface-2 px-3">
              <option value="mes">Mes départements ({viewer.departments.join(", ")})</option>
              <option value="tous">Toute la France</option>
              {DEPARTMENTS.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.name}</option>)}
            </select>
            <input type="hidden" name="filtres" value="1" />
            <AutoSubmit />
          </form>
          {tab === "chantiers" ? (
          <nav aria-label="Type de pose" className="flex gap-2 overflow-x-auto">
            <Chip href={link({ type: "" })} active={!type}>Toutes poses</Chip>
            {(Object.keys(JOB_TYPES) as JobType[]).map((t) => <Chip key={t} href={link({ type: t })} active={type === t}>{JOB_TYPES[t]}</Chip>)}
          </nav>
          ) : null}
        </div>
      </details>

      {tab === "chantiers" ? (
        <>
          {jobs.length ? (
            <ul className="flex flex-col gap-3">{jobs.map((j) => <li key={j.id}><JobCard j={j} reliability={j.company_id ? reliability.get(j.company_id) : undefined} /></li>)}</ul>
          ) : (
            <EmptyState
              title={dep === "mes" ? "Aucun chantier dans tes départements pour l'instant." : "Aucun chantier avec ces filtres."}
              action={isInstaller ? <ButtonLink href="/publier" variant="secondary">Publier un chantier</ButtonLink> : <ButtonLink href={link({ dep: "tous" })} variant="secondary">Voir toute la France</ButtonLink>}
            >
              La liste se met à jour toute seule.
            </EmptyState>
          )}
        </>
      ) : crews.length ? (
        <ul className="flex flex-col gap-3">
          {crews.map((c) => (
            <li key={c.id}>
              <Card className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/chantiers/equipes/${c.company?.id}`} className="text-lg font-bold underline">{c.company?.name}</Link>
                  <span className="text-muted">{c.department}</span>
                </div>
                <p>Libre du {formatDay(c.date_from)} au {formatDay(c.date_to)}</p>
                {c.note ? <p className="text-sm text-muted">{c.note}</p> : null}
                {isInstaller ? <ButtonLink href={`/publier?equipe=${c.company?.id}`} variant="secondary">Proposer un chantier</ButtonLink> : null}
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Aucune équipe disponible dans ces départements.">
          Les équipes de pose publient ici leurs périodes libres.
        </EmptyState>
      )}
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "true" : undefined} className={`min-h-11 shrink-0 rounded-full border px-4 py-2.5 text-sm ${active ? "border-brand bg-brand/15 font-semibold text-brand" : "border-line text-muted"}`}>
      {children}
    </Link>
  );
}
