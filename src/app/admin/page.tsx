import type { Metadata } from "next";
import { nowMs } from "@/lib/domain/time";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_STATUS, COMPANY_TYPES } from "@/lib/domain/labels";
import { Badge, Card, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminHome() {
  const supabase = await createClient();
  const [users, verified, pendingCompanies, pendingDocs, freeMode, stats, openReports, claims30, jobClaims30, reports30] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", "verified"),
    supabase.from("companies").select("id, name, type, status, created_at").eq("status", "pending").order("created_at"),
    supabase.from("documents").select("id, company_id, created_at").eq("status", "pending").order("created_at"),
    supabase.from("app_settings").select("value").eq("key", "launch_free_mode").single(),
    supabase.rpc("admin_daily_stats", { p_days: 28 }),
    supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    supabase.from("appointment_claims").select("id", { count: "exact", head: true }).gte("claimed_at", new Date(nowMs() - 30 * 86_400_000).toISOString()),
    supabase.from("job_claims").select("id", { count: "exact", head: true }).gte("claimed_at", new Date(nowMs() - 30 * 86_400_000).toISOString()),
    supabase.from("reports").select("id", { count: "exact", head: true }).gte("created_at", new Date(nowMs() - 30 * 86_400_000).toISOString()),
  ]);
  const days = stats.data ?? [];
  const today = days[days.length - 1];
  const businessDays = days.filter((d) => d.is_business_day).slice(-20);
  const avgClaims = businessDays.length ? businessDays.reduce((s, d) => s + d.claimed + d.jobs_claimed, 0) / businessDays.length : 0;
  const totalClaims30 = (claims30.count ?? 0) + (jobClaims30.count ?? 0);
  const disputeRate = totalClaims30 ? Math.round(((reports30.count ?? 0) / totalClaims30) * 100) : 0;
  const last14 = days.slice(-14);
  const max = Math.max(1, ...last14.map((d) => Math.max(d.published + d.jobs_published, d.claimed + d.jobs_claimed)));

  // Queue = pending companies + companies that sent a new document to check.
  const queueIds = new Set<string>([
    ...(pendingCompanies.data ?? []).map((c) => c.id),
    ...(pendingDocs.data ?? []).map((d) => d.company_id),
  ]);
  const { data: queue } = queueIds.size
    ? await supabase.from("companies").select("id, name, type, status, created_at").in("id", [...queueIds]).order("created_at")
    : { data: [] };
  const docsPerCompany = (id: string) => (pendingDocs.data ?? []).filter((d) => d.company_id === id).length;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Tableau de bord</PageTitle>

      <Card className="border-brand/60">
        <p className="text-sm text-muted">Indicateur n°1 · prises par jour ouvré, RDV + chantiers (moyenne 20 derniers jours ouvrés)</p>
        <p className="text-4xl font-bold">{avgClaims.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</p>
        <p className="text-sm text-muted">
          Aujourd&apos;hui : RDV {today?.published ?? 0} publiés · {today?.claimed ?? 0} pris — Chantiers {today?.jobs_published ?? 0} publiés · {today?.jobs_claimed ?? 0} pris
        </p>
        <div className="mt-4 flex h-24 items-end gap-1" role="img" aria-label="Annonces publiées et prises sur 14 jours">
          {last14.map((d) => (
            <div key={d.day} className="flex flex-1 items-end gap-px" title={`${d.day} : RDV ${d.published} publiés / ${d.claimed} pris · chantiers ${d.jobs_published} publiés / ${d.jobs_claimed} pris`}>
              <div className="flex-1 rounded-t bg-muted/40" style={{ height: `${((d.published + d.jobs_published) / max) * 100}%` }} />
              <div className="flex-1 rounded-t bg-brand" style={{ height: `${((d.claimed + d.jobs_claimed) / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted">14 derniers jours · gris : publiés · vert : pris</p>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi label="Inscrits" value={users.count ?? 0} />
        <Kpi label="Entreprises vérifiées" value={verified.count ?? 0} />
        <Kpi label="Entreprises à vérifier" value={pendingCompanies.data?.length ?? 0} />
        <Kpi label="Documents à contrôler" value={pendingDocs.data?.length ?? 0} />
        <Kpi label="Signalements à traiter" value={openReports.count ?? 0} />
        <Kpi label="Taux de litiges (30 j)" value={`${disputeRate} %`} />
      </div>

      <p className="text-muted">
        Mode lancement gratuit :{" "}
        <Link href="/admin/reglages" className="font-semibold text-ink underline">
          {freeMode.data?.value === true ? "activé" : "désactivé"}
        </Link>
      </p>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">À traiter</h2>
        {queue && queue.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {queue.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/entreprises/${c.id}`}>
                  <Card className="flex items-center justify-between gap-3 hover:border-muted">
                    <div>
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-sm text-muted">
                        {COMPANY_TYPES[c.type].label} · inscrite le {new Date(c.created_at).toLocaleDateString("fr-FR")}
                        {docsPerCompany(c.id) ? ` · ${docsPerCompany(c.id)} document(s) à contrôler` : ""}
                      </p>
                    </div>
                    <Badge tone={COMPANY_STATUS[c.status].tone}>{COMPANY_STATUS[c.status].label}</Badge>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Rien à traiter.">Les nouvelles inscriptions et les documents envoyés apparaîtront ici.</EmptyState>
        )}
      </section>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </Card>
  );
}
