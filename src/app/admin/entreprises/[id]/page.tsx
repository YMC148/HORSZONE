import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_STATUS, COMPANY_TYPES, DOCUMENT_STATUS, PRODUCTS } from "@/lib/domain/labels";
import { DOCUMENT_RULES, daysUntil, requiredDocumentTypes } from "@/lib/domain/documents";
import { Badge, Button, Card, PageTitle, inputClass } from "@/components/ui";
import { reviewDocumentAction, setCompanyStatusAction } from "../../actions";
import { Flash } from "../../flash";
import { checkSiren } from "@/lib/verification";

export const metadata: Metadata = { title: "Vérification · Admin" };

export default async function CompanyReviewPage({ params, searchParams }: PageProps<"/admin/entreprises/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!company) notFound();

  const [{ data: docs }, { data: deps }, { data: members }, { data: missing }, sirenHint] = await Promise.all([
    supabase.from("documents").select("*").eq("company_id", id).order("created_at", { ascending: false }),
    supabase.from("company_departments").select("department").eq("company_id", id),
    supabase.from("company_members").select("user_id, role").eq("company_id", id),
    supabase.rpc("missing_documents", { target: id }),
    checkSiren(company.siren),
  ]);
  const { data: people } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone")
    .in("id", (members ?? []).map((m) => m.user_id));

  // Short-lived links to view the private files (admin read is allowed by storage RLS).
  const signed = await Promise.all(
    (docs ?? []).map(async (d) => {
      const { data } = await supabase.storage.from("documents").createSignedUrl(d.storage_path, 600);
      return [d.id, data?.signedUrl ?? null] as const;
    }),
  );
  const urlOf = Object.fromEntries(signed);
  const status = COMPANY_STATUS[company.status];
  const annuaireUrl = `https://annuaire-entreprises.data.gouv.fr/entreprise/${company.siren}`;

  return (
    <div className="flex flex-col gap-6">
      <Flash searchParams={searchParams} />
      <PageTitle sub={`${COMPANY_TYPES[company.type].label} · SIREN ${company.siren}`}>{company.name}</PageTitle>

      <Card className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span>Statut</span>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        {company.status_reason ? <p className="text-sm text-muted">Motif : {company.status_reason}</p> : null}
        <p className="text-sm text-muted">Produits : {company.products.map((p) => PRODUCTS[p]).join(", ") || "—"}</p>
        <p className="text-sm text-muted">Départements : {(deps ?? []).map((d) => d.department).sort().join(", ")}</p>
        <p className="text-sm text-muted">
          Documents manquants ou non validés :{" "}
          {missing && missing.length ? missing.map((t) => DOCUMENT_RULES[t].label).join(", ") : "aucun"}
        </p>
        <a href={annuaireUrl} target="_blank" rel="noreferrer" className="text-sm text-brand underline">
          Vérifier le SIREN sur l&apos;annuaire des entreprises ↗
        </a>
        <p className={`text-sm ${sirenHint.ok ? "text-brand" : "text-warning"}`}>
          Contrôle automatique : {sirenHint.details}
        </p>
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">Membres</h2>
        {(people ?? []).map((p) => (
          <p key={p.id} className="text-muted">
            {p.full_name || "—"} · {p.email} {p.phone ? `· ${p.phone}` : ""} ·{" "}
            {members?.find((m) => m.user_id === p.id)?.role === "owner" ? "responsable" : "membre"}
          </p>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Justificatifs</h2>
        {requiredDocumentTypes(company.type).map((type) => {
          const list = (docs ?? []).filter((d) => d.type === type);
          return (
            <Card key={type} className="flex flex-col gap-3">
              <p className="font-semibold">{DOCUMENT_RULES[type].label}</p>
              {list.length === 0 ? <p className="text-sm text-danger">Pas encore envoyé.</p> : null}
              {list.map((d) => {
                const days = daysUntil(d.expires_on);
                return (
                  <div key={d.id} className="flex flex-col gap-2 rounded-xl border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm">
                        {d.file_name} · envoyé le {new Date(d.created_at).toLocaleDateString("fr-FR")}
                      </span>
                      <Badge tone={d.status === "approved" ? "ok" : d.status === "pending" ? "wait" : "bad"}>
                        {DOCUMENT_STATUS[d.status]}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted">
                      {d.issued_on ? `Délivré le ${d.issued_on} · ` : ""}valable jusqu&apos;au {d.expires_on}
                      {days < 0 ? " · EXPIRÉ" : ""}
                      {d.rge_qualification ? ` · ${d.rge_qualification}` : ""}
                      {d.review_reason ? ` · Motif : ${d.review_reason}` : ""}
                    </p>
                    {urlOf[d.id] ? (
                      <a href={urlOf[d.id]!} target="_blank" rel="noreferrer" className="text-brand underline">
                        Ouvrir le document ↗
                      </a>
                    ) : null}
                    {d.status === "pending" ? (
                      <form action={reviewDocumentAction} className="flex flex-col gap-2">
                        <input type="hidden" name="companyId" value={company.id} />
                        <input type="hidden" name="documentId" value={d.id} />
                        <label className="text-sm" htmlFor={`exp-${d.id}`}>
                          Date de fin à retenir (corrige si l&apos;entreprise s&apos;est trompée)
                        </label>
                        <input id={`exp-${d.id}`} name="expiresOn" type="date" defaultValue={d.expires_on} className={inputClass} />
                        <label className="text-sm" htmlFor={`reason-${d.id}`}>Motif (obligatoire si refus)</label>
                        <input id={`reason-${d.id}`} name="reason" className={inputClass} placeholder="Ex. : document illisible" />
                        <div className="grid grid-cols-2 gap-2">
                          <Button type="submit" name="decision" value="approve">Valider</Button>
                          <Button type="submit" name="decision" value="reject" variant="danger">Refuser</Button>
                        </div>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </Card>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Décision sur l&apos;entreprise</h2>
        <form action={setCompanyStatusAction} className="flex flex-col gap-3">
          <input type="hidden" name="companyId" value={company.id} />
          <label htmlFor="reason" className="text-sm">Motif (montré à l&apos;entreprise, obligatoire pour refuser, suspendre ou radier)</label>
          <input id="reason" name="reason" className={inputClass} />
          <div className="grid grid-cols-2 gap-2">
            <Button type="submit" name="status" value="verified">Vérifier</Button>
            <Button type="submit" name="status" value="rejected" variant="danger">Refuser</Button>
            <Button type="submit" name="status" value="suspended" variant="secondary">Suspendre</Button>
            <Button type="submit" name="status" value="struck_off" variant="danger">Radier</Button>
            <Button type="submit" name="status" value="pending" variant="secondary" className="col-span-2">
              Remettre en attente
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
