import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_STATUS, COMPANY_TYPES, type CompanyStatus } from "@/lib/domain/labels";
import { Badge, Card, PageTitle, inputClass } from "@/components/ui";

export const metadata: Metadata = { title: "Entreprises · Admin" };

export default async function CompaniesPage({ searchParams }: PageProps<"/admin/entreprises">) {
  const { q, statut } = await searchParams;
  const supabase = await createClient();
  let query = supabase.from("companies").select("id, name, siren, type, status, created_at").order("created_at", { ascending: false }).limit(200);
  if (typeof statut === "string" && statut in COMPANY_STATUS) query = query.eq("status", statut as CompanyStatus);
  if (typeof q === "string" && q.trim()) {
    const term = q.trim().replace(/[%,()]/g, "");
    query = /^\d+$/.test(term) ? query.like("siren", `${term}%`) : query.ilike("name", `%${term}%`);
  }
  const { data } = await query;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Entreprises</PageTitle>
      <form className="flex flex-col gap-2 sm:flex-row" role="search">
        <label htmlFor="q" className="sr-only">Rechercher</label>
        <input id="q" name="q" defaultValue={typeof q === "string" ? q : ""} placeholder="Nom ou SIREN" className={inputClass} />
        <label htmlFor="statut" className="sr-only">Statut</label>
        <select id="statut" name="statut" defaultValue={typeof statut === "string" ? statut : ""} className={inputClass}>
          <option value="">Tous les statuts</option>
          {Object.entries(COMPANY_STATUS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <button className="min-h-12 rounded-xl bg-surface-2 px-5" type="submit">Filtrer</button>
      </form>
      <ul className="flex flex-col gap-2">
        {(data ?? []).map((c) => (
          <li key={c.id}>
            <Link href={`/admin/entreprises/${c.id}`}>
              <Card className="flex items-center justify-between gap-3 hover:border-muted">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-muted">{COMPANY_TYPES[c.type].label} · SIREN {c.siren}</p>
                </div>
                <Badge tone={COMPANY_STATUS[c.status].tone}>{COMPANY_STATUS[c.status].label}</Badge>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
