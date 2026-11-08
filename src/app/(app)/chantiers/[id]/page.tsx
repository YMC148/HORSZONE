import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { signedPhotoUrls } from "@/lib/photos";
import { departmentLabel } from "@/lib/domain/departments";
import { AIDS, BUILDINGS, JOB_STATUS, JOB_TYPES, formatEuros } from "@/lib/domain/labels";
import { Badge, Banner, Card } from "@/components/ui";
import { LiveRefresh } from "@/components/live-refresh";
import { ReliabilityBadge } from "@/components/reliability";
import { getReliability } from "@/lib/reliability";
import { ClaimButton } from "@/components/claim-button";
import { Chat } from "@/components/chat";
import { formatDay } from "@/components/job-card";
import { claimJobAction } from "../actions";
import { AcceptButton, CancelJobPanel, ClientInformedReminder, FinishForm, ReleaseJobPanel, ReportJobPanel, StartButton } from "./job-actions";

export const metadata: Metadata = { title: "Chantier" };

const STEPS = ["claimed", "in_progress", "finished", "accepted"] as const;
const STEP_LABELS = { claimed: "Planifié", in_progress: "En cours", finished: "Terminé", accepted: "Réceptionné" };

export default async function JobPage({ params, searchParams }: PageProps<"/chantiers/[id]">) {
  const { id } = await params;
  const { publie } = await searchParams;
  const viewer = await requireMember();
  const supabase = await createClient();
  const { data: j } = await supabase
    .from("jobs")
    .select("*, publisher:companies!jobs_company_id_fkey(id, name, status, phone), taker:companies!jobs_claimed_by_company_fkey(id, name, phone)")
    .eq("id", id)
    .maybeSingle();

  if (!j) {
    return (
      <div className="flex flex-col gap-4">
        <Banner tone="wait" title="Ce chantier n'est plus disponible.">Une autre équipe l&apos;a pris, ou il a été annulé.</Banner>
        <Link href="/chantiers" className="text-brand underline">← Retour aux chantiers</Link>
      </div>
    );
  }

  const mine = j.company_id === viewer.company.id;
  const taken = j.claimed_by_company === viewer.company.id;
  const participant = mine || taken;

  let claimBlock: React.ReactNode = null;
  if (j.status === "open" && !mine) {
    let reason: string | undefined;
    if (viewer.company.type !== "equipe_pose" && viewer.company.type !== "installateur") reason = "Les chantiers sont pris par les équipes de pose et les installateurs.";
    else if (!viewer.canClaim) reason = "Ton entreprise doit être vérifiée, avec des justificatifs à jour. Voir « Mon compte ».";
    else if (j.is_aided) {
      const { data: hasRge } = await supabase.rpc("company_has_valid_rge", { target: viewer.company.id, jt: j.job_type });
      if (!hasRge) reason = `Chantier aidé : il faut un certificat RGE valide pour « ${JOB_TYPES[j.job_type]} ». Ajoute-le dans « Mon compte ».`;
    }
    claimBlock = (
      <ClaimButton id={j.id} disabledReason={reason} claim={claimJobAction} label="Je prends ce chantier"
        commitment="Sous-traitance au forfait : tu diriges et encadres tes propres poseurs, et tu t'engages à réaliser le chantier." />
    );
  }

  const { data: messages } = participant && j.claimed_by_company
    ? await supabase.from("messages").select("id, body, created_at, is_system, sender_company").eq("job_id", id).order("id")
    : { data: [] };
  const photos = participant ? await signedPhotoUrls(j.finish_photo_paths) : [];
  const names: Record<string, string> = {};
  if (j.publisher) names[j.publisher.id] = j.publisher.name;
  if (j.taker) names[j.taker.id] = j.taker.name;
  const reliability = await getReliability([j.company_id, j.claimed_by_company]);
  const stepIndex = STEPS.indexOf(j.status as (typeof STEPS)[number]);
  const takerRank = j.publisher_rank + 1;

  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh table="jobs" filter={`id=eq.${j.id}`} channel={`job-${j.id}`} />
      <Link href="/chantiers" className="text-muted underline">← Chantiers</Link>
      {publie ? <Banner tone="ok" title="Chantier publié !">{j.proposed_to ? "L'équipe choisie le voit dans son fil." : "Les équipes de ce département le voient en direct."}</Banner> : null}

      {mine && (j.status === "claimed" || j.status === "in_progress") && !j.client_informed_at ? <ClientInformedReminder id={j.id} /> : null}

      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <p className="text-2xl font-bold">{JOB_TYPES[j.job_type]}</p>
          <Badge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</Badge>
        </div>
        <p className="text-lg">{j.power_or_model}</p>
        <p>{j.city} · {j.postal_code}</p>
        <p className="text-muted">{departmentLabel(j.department)}</p>
        <p className="text-2xl font-bold text-brand">{formatEuros(j.price_eur)} HT <span className="text-base font-normal text-muted">au forfait</span></p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3">
          <Info label="Dates" value={j.date_from === j.date_to ? formatDay(j.date_from) : `${formatDay(j.date_from)} → ${formatDay(j.date_to)}`} />
          <Info label="Durée estimée" value={`${Number(j.duration_days)} jour(s)`} />
          <Info label="Matériel" value={j.material_provided ? "Fourni par le donneur d'ordre" : "À fournir par l'équipe"} />
          <Info label="Bâtiment" value={BUILDINGS[j.building_type]} />
          <Info label="Aide publique" value={j.is_aided ? j.aid_types.map((a) => AIDS[a]).join(", ") : "Non"} />
          <Info label="Rang du preneur" value={`Rang ${takerRank}`} />
        </dl>
        {j.is_aided ? <p className="rounded-xl bg-surface-2 p-3 text-sm">Chantier aidé : réservé aux équipes avec un RGE valide pour ce type de pose.</p> : null}
        {j.notes ? <p className="whitespace-pre-wrap border-t border-line pt-3">{j.notes}</p> : null}
        <p className="text-sm text-muted">
          Donneur d&apos;ordre : {j.publisher?.name}{j.publisher?.status === "verified" ? <span className="text-brand"> ✓ vérifié</span> : null}
          {" · "}<ReliabilityBadge r={reliability.get(j.company_id)} />
          {j.taker ? <><br />Sous-traitant : {j.taker.name} · <ReliabilityBadge r={reliability.get(j.taker.id)} /></> : null}
        </p>
        {j.client_informed_at ? <p className="text-sm text-muted">✓ Client informé de la sous-traitance le {new Date(j.client_informed_at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}</p> : null}
      </Card>

      {claimBlock}

      {participant && stepIndex >= 0 ? (
        <section aria-label="Suivi" className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Suivi</h2>
          <ol className="grid grid-cols-4 gap-1 text-center text-xs">
            {STEPS.map((s, i) => (
              <li key={s} className={`rounded-lg px-1 py-2 ${i <= stepIndex ? "bg-brand/20 font-semibold text-brand" : "bg-surface-2 text-muted"}`}>{STEP_LABELS[s]}</li>
            ))}
          </ol>
          {taken && j.status === "claimed" ? <StartButton id={j.id} blocked={!j.client_informed_at} /> : null}
          {taken && j.status === "in_progress" ? <FinishForm id={j.id} companyId={viewer.company.id} /> : null}
          {mine && j.status === "finished" ? <AcceptButton id={j.id} /> : null}
          {photos.length ? (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Photo de fin de chantier" className="aspect-square w-full rounded-xl object-cover" />
                </a>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {participant && j.claimed_by_company ? (
        <Chat parent={{ kind: "job", id: j.id }} myCompanyId={viewer.company.id} initial={messages ?? []} names={names} readOnly={j.status === "cancelled"} />
      ) : null}

      {participant ? (
        <section className="flex flex-col gap-2" aria-label="Actions">
          {taken && j.status === "claimed" ? <ReleaseJobPanel id={j.id} /> : null}
          {mine && (j.status === "open" || j.status === "claimed") ? <CancelJobPanel id={j.id} /> : null}
          {j.claimed_by_company ? <ReportJobPanel id={j.id} /> : null}
        </section>
      ) : null}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
