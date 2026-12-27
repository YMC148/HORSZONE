import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { COMPANY_STATUS, COMPANY_TYPES, DOCUMENT_STATUS, PRODUCTS } from "@/lib/domain/labels";
import { DOCUMENT_RULES, daysUntil, requiredDocumentTypes } from "@/lib/domain/documents";
import { ClaimStatus } from "@/components/claim-status";
import { Badge, Banner, Button, ButtonLink, Card, PageTitle } from "@/components/ui";
import { DepartmentsForm, InviteForm } from "./forms";
import { PushToggle } from "@/components/push-toggle";
import { removeMemberAction, revokeInvitationAction, signOutAction } from "./actions";

export const metadata: Metadata = { title: "Mon compte" };

function formatDate(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default async function AccountPage({ searchParams }: PageProps<"/compte">) {
  const viewer = await requireMember();
  const { bienvenue, document } = await searchParams;
  const company = viewer.company;
  const isOwner = viewer.role === "owner";
  const supabase = await createClient();

  const [{ data: docs }, { data: members }, { data: invitations }] = await Promise.all([
    supabase.from("documents").select("*").eq("company_id", company.id).order("created_at", { ascending: false }),
    supabase.from("company_members").select("user_id, role").eq("company_id", company.id),
    isOwner
      ? supabase.from("company_invitations").select("id, email").eq("company_id", company.id)
      : Promise.resolve({ data: [] as { id: string; email: string }[] }),
  ]);

  const { data: memberProfiles } = await supabase
    .from("profiles")
    .select("id, full_name, email")
    .in("id", (members ?? []).map((m) => m.user_id));
  const status = COMPANY_STATUS[company.status];

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Mon compte</PageTitle>

      {bienvenue ? (
        <Banner tone="ok" title="Entreprise créée !">
          Dernière étape : ajoute tes justificatifs ci-dessous. On les vérifie sous 24 h ouvrées.
        </Banner>
      ) : null}
      {document ? <Banner tone="ok" title="Document envoyé. On le contrôle rapidement." /> : null}
      <ClaimStatus viewer={viewer} />

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xl font-bold">{company.name}</p>
            <p className="text-muted">
              {COMPANY_TYPES[company.type].label} · SIREN {company.siren}
            </p>
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="mt-3 text-muted">{company.products.map((p) => PRODUCTS[p]).join(" · ")}</p>
        {company.type === "equipe_pose" ? (
          <ButtonLink href="/compte/profil-equipe" variant="secondary" className="mt-3 w-full">Mon profil d&apos;équipe</ButtonLink>
        ) : null}
      </Card>

      <section id="justificatifs" className="flex scroll-mt-20 flex-col gap-3">
        <h2 className="text-xl font-bold">Justificatifs</h2>
        {requiredDocumentTypes(company.type).map((type) => {
          const latest = docs?.find((d) => d.type === type);
          const days = latest ? daysUntil(latest.expires_on) : null;
          const expired = days !== null && days < 0;
          return (
            <Card key={type} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{DOCUMENT_RULES[type].label}</p>
                {!latest ? (
                  <Badge tone="bad">À envoyer</Badge>
                ) : expired ? (
                  <Badge tone="bad">Expiré</Badge>
                ) : (
                  <Badge tone={latest.status === "approved" ? "ok" : latest.status === "pending" ? "wait" : "bad"}>
                    {DOCUMENT_STATUS[latest.status]}
                  </Badge>
                )}
              </div>
              {latest ? (
                <p className="text-sm text-muted">
                  Valable jusqu&apos;au {formatDate(latest.expires_on)}
                  {days !== null && days >= 0 && days <= 30 ? <span className="text-warning"> — expire dans {days} jours</span> : null}
                  {latest.status === "rejected" && latest.review_reason ? (
                    <span className="block text-danger">Refusé : {latest.review_reason}</span>
                  ) : null}
                </p>
              ) : (
                <p className="text-sm text-muted">{DOCUMENT_RULES[type].help}</p>
              )}
              <ButtonLink href={`/compte/justificatifs?type=${type}`} variant={latest && !expired && latest.status !== "rejected" ? "secondary" : "primary"}>
                {latest ? "Envoyer une nouvelle version" : "Ajouter"}
              </ButtonLink>
            </Card>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Abonnement</h2>
        <ButtonLink href="/compte/abonnement" variant="secondary">
          {viewer.hasAccess ? "Mon abonnement et mes factures" : "S'abonner"}
        </ButtonLink>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Notifications</h2>
        <PushToggle newListings={viewer.profile?.notify_new_listings ?? true} emailAlerts={viewer.profile?.notify_email ?? true} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Départements</h2>
        <p className="text-muted">Tu vois et reçois les RDV de ces départements.</p>
        {isOwner ? (
          <DepartmentsForm defaultValue={viewer.departments} />
        ) : (
          <p>{viewer.departments.join(", ")}</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Équipe</h2>
        <ul className="flex flex-col gap-2">
          {(members ?? []).map((m) => {
            const p = memberProfiles?.find((x) => x.id === m.user_id);
            return (
              <li key={m.user_id}>
                <Card className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{p?.full_name || p?.email}</p>
                    <p className="text-sm text-muted">{m.role === "owner" ? "Responsable" : "Membre"}</p>
                  </div>
                  {isOwner && m.role !== "owner" ? (
                    <form action={removeMemberAction}>
                      <input type="hidden" name="userId" value={m.user_id} />
                      <Button variant="ghost" type="submit">Retirer</Button>
                    </form>
                  ) : null}
                </Card>
              </li>
            );
          })}
          {(invitations ?? []).map((i) => (
            <li key={i.id}>
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{i.email}</p>
                  <p className="text-sm text-muted">Invitation envoyée — elle se connecte avec cet e-mail</p>
                </div>
                <form action={revokeInvitationAction}>
                  <input type="hidden" name="id" value={i.id} />
                  <Button variant="ghost" type="submit">Annuler</Button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
        {isOwner ? <InviteForm /> : null}
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <p className="text-muted">Connecté avec {viewer.email}</p>
        <ButtonLink href="/compte/donnees" variant="secondary">Mes données personnelles (export, suppression)</ButtonLink>
        <form action={signOutAction}>
          <Button variant="secondary" type="submit" className="w-full">Me déconnecter</Button>
        </form>
        <p className="text-center text-sm text-muted">
          <a className="underline" href="/cgu">CGU</a> · <a className="underline" href="/confidentialite">Confidentialité</a> ·{" "}
          <a className="underline" href="/mentions-legales">Mentions légales</a>
        </p>
      </section>
    </div>
  );
}
