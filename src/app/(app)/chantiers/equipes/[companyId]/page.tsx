import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { signedPhotoUrls } from "@/lib/photos";
import { JOB_TYPES } from "@/lib/domain/labels";
import { utcToParisParts, nowMs } from "@/lib/domain/time";
import { formatDay } from "@/components/job-card";
import { ButtonLink, Card, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Équipe de pose" };

export default async function CrewPage({ params }: PageProps<"/chantiers/equipes/[companyId]">) {
  const { companyId } = await params;
  const viewer = await requireMember();
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("id, name, type, status").eq("id", companyId).maybeSingle();
  if (!company || company.type !== "equipe_pose") notFound();
  const today = utcToParisParts(new Date(nowMs())).date;
  const [{ data: profile }, { data: slots }, { data: deps }, rge] = await Promise.all([
    supabase.from("crew_profiles").select("*").eq("company_id", companyId).maybeSingle(),
    supabase.from("crew_availability").select("*").eq("company_id", companyId).gte("date_to", today).order("date_from"),
    supabase.from("company_departments").select("department").eq("company_id", companyId),
    Promise.all((["pv", "pac_air_eau", "batterie"] as const).map(async (t) => [t, (await supabase.rpc("company_has_valid_rge", { target: companyId, jt: t })).data] as const)),
  ]);
  const photos = await signedPhotoUrls(profile?.photo_paths ?? []);
  const rgeTypes = rge.filter(([, ok]) => ok).map(([t]) => JOB_TYPES[t]);

  return (
    <div className="flex flex-col gap-4">
      <Link href="/chantiers?vue=equipes" className="text-muted underline">← Équipes dispo</Link>
      <PageTitle sub={company.status === "verified" ? "✓ Entreprise vérifiée par Hors Zone" : "Vérification en cours"}>{company.name}</PageTitle>
      <Card className="grid grid-cols-2 gap-3">
        <div><p className="text-sm text-muted">Poseurs</p><p className="text-xl font-bold">{profile?.installers_count ?? "—"}</p></div>
        <div><p className="text-sm text-muted">Véhicules</p><p className="text-xl font-bold">{profile?.vehicles_count ?? "—"}</p></div>
        <div className="col-span-2"><p className="text-sm text-muted">Types de pose</p><p>{profile?.job_types.map((t) => JOB_TYPES[t]).join(", ") || "—"}</p></div>
        <div className="col-span-2"><p className="text-sm text-muted">RGE validé par Hors Zone</p><p>{rgeTypes.length ? rgeTypes.join(", ") : "Aucun"}</p></div>
        {profile?.certifications ? <div className="col-span-2"><p className="text-sm text-muted">Certifications</p><p>{profile.certifications}</p></div> : null}
        <div className="col-span-2"><p className="text-sm text-muted">Zones</p><p>{(deps ?? []).map((d) => d.department).sort().join(", ")}</p></div>
      </Card>
      {profile?.description ? <p className="whitespace-pre-wrap">{profile.description}</p> : null}
      {photos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={u} src={u} alt="Chantier réalisé par l'équipe" className="aspect-square w-full rounded-xl object-cover" />
          ))}
        </div>
      ) : null}
      <h2 className="text-xl font-bold">Disponibilités</h2>
      {slots?.length ? (
        <ul className="flex flex-col gap-2">
          {slots.map((s) => <li key={s.id}><Card>{s.department} · du {formatDay(s.date_from)} au {formatDay(s.date_to)}{s.note ? <span className="block text-sm text-muted">{s.note}</span> : null}</Card></li>)}
        </ul>
      ) : <p className="text-muted">Aucune disponibilité publiée.</p>}
      {viewer.company.type === "installateur" && company.status === "verified" ? (
        <ButtonLink href={`/publier?equipe=${company.id}`}>Proposer un chantier à cette équipe</ButtonLink>
      ) : null}
    </div>
  );
}
