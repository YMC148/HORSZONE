import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_STATUS, COMPANY_TYPES } from "@/lib/domain/labels";
import { Badge, Card, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminHome() {
  const supabase = await createClient();
  const [users, verified, pendingCompanies, pendingDocs, freeMode] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("companies").select("id", { count: "exact", head: true }).eq("status", "verified"),
    supabase.from("companies").select("id, name, type, status, created_at").eq("status", "pending").order("created_at"),
    supabase.from("documents").select("id, company_id, created_at").eq("status", "pending").order("created_at"),
    supabase.from("app_settings").select("value").eq("key", "launch_free_mode").single(),
  ]);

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
        <p className="text-sm text-muted">Indicateur n°1 · prises par jour ouvré</p>
        <p className="text-4xl font-bold">—</p>
        <p className="text-sm text-muted">S&apos;affichera dès l&apos;ouverture de la bourse RDV (étape 2).</p>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Inscrits" value={users.count ?? 0} />
        <Kpi label="Entreprises vérifiées" value={verified.count ?? 0} />
        <Kpi label="Entreprises à vérifier" value={pendingCompanies.data?.length ?? 0} />
        <Kpi label="Documents à contrôler" value={pendingDocs.data?.length ?? 0} />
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

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </Card>
  );
}
