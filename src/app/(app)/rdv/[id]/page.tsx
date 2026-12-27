import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { decryptContact, type ClientContact } from "@/lib/crypto";
import { departmentLabel } from "@/lib/domain/departments";
import { formatSlot, relativeDay, utcToParisParts , nowMs } from "@/lib/domain/time";
import {
  APPOINTMENT_STATUS, CONSENT_CHANNELS, HOUSING, INCOME, ORIGINS, OUTCOMES, PRODUCTS, CAN_TAKE_RDV,
} from "@/lib/domain/labels";
import { Badge, Banner, Card } from "@/components/ui";
import { LiveRefresh } from "@/components/live-refresh";
import { ReliabilityBadge } from "@/components/reliability";
import { getReliability } from "@/lib/reliability";
import { ClaimButton } from "@/components/claim-button";
import { Chat } from "@/components/chat";
import { claimAppointmentAction } from "../actions";
import { CancelPanel, OutcomePanel, ReleasePanel, ReportPanel, ReschedulePanel } from "@/components/manage-panels";

export const metadata: Metadata = { title: "RDV" };

export default async function AppointmentPage({ params, searchParams }: PageProps<"/rdv/[id]">) {
  const { id } = await params;
  const { publie } = await searchParams;
  const viewer = await requireMember();
  const supabase = await createClient();

  const { data: a } = await supabase
    .from("appointments")
    .select("*, publisher:companies!appointments_company_id_fkey(id, name, status, phone), taker:companies!appointments_claimed_by_company_fkey(id, name, phone)")
    .eq("id", id)
    .maybeSingle();

  if (!a) {
    return (
      <div className="flex flex-col gap-4">
        <Banner tone="wait" title="Ce RDV n'est plus disponible.">Un autre pro l&apos;a pris, ou il a été annulé.</Banner>
        <Link href="/rdv" className="text-brand underline">← Retour aux RDV</Link>
      </div>
    );
  }

  const mine = a.company_id === viewer.company.id;
  const taken = a.claimed_by_company === viewer.company.id;
  const participant = mine || taken;
  const past = new Date(a.starts_at).getTime() <= nowMs();
  const status = APPOINTMENT_STATUS[a.status];

  // Contacts: RLS returns the row only to the publisher and the current taker.
  let contact: ClientContact | null = null;
  let contactPurged = false;
  if (participant) {
    const { data: c } = await supabase.from("appointment_contacts").select("ciphertext").eq("appointment_id", id).maybeSingle();
    if (c) contact = decryptContact(c.ciphertext);
    else contactPurged = mine || taken;
  }

  const { data: messages } = participant && a.claimed_by_company
    ? await supabase.from("messages").select("id, body, created_at, is_system, sender_company").eq("appointment_id", id).order("id")
    : { data: [] };

  const names: Record<string, string> = {};
  if (a.publisher) names[a.publisher.id] = a.publisher.name;
  if (a.taker) names[a.taker.id] = a.taker.name;

  let claimBlock: React.ReactNode = null;
  if (a.status === "open" && !mine) {
    const reason = !CAN_TAKE_RDV.includes(viewer.company.type)
      ? "Les équipes de pose prennent des chantiers, pas des RDV."
      : !viewer.canClaim
        ? "Ton entreprise doit être vérifiée, avec des justificatifs à jour. Voir « Mon compte »."
        : undefined;
    claimBlock = <ClaimButton id={a.id} disabledReason={reason} claim={claimAppointmentAction} />;
  }

  const reliability = await getReliability([a.company_id, a.claimed_by_company]);
  const parts = utcToParisParts(new Date(a.starts_at));
  const rel = relativeDay(a.starts_at);
  const mapsUrl = contact ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}` : "";

  return (
    <div className="flex flex-col gap-5">
      <LiveRefresh table="appointments" filter={`id=eq.${a.id}`} channel={`appt-${a.id}`} />
      <Link href="/rdv" className="text-muted underline">← RDV</Link>

      {publie ? <Banner tone="ok" title="RDV publié !">Les pros de ce département le voient en direct. Tu seras prévenu dès qu&apos;il est pris.</Banner> : null}
      {taken && a.status === "claimed" && !past ? (
        <Banner tone="ok" title="Ce RDV est à toi.">Appelle le client pour confirmer, et mets-toi d&apos;accord sur la commission dans la discussion.</Banner>
      ) : null}

      <Card className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-2xl font-bold">{formatSlot(a.starts_at)}</p>
            {rel ? <p className="font-semibold text-gold">{rel}</p> : null}
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="text-lg">{a.city} · {a.postal_code}</p>
        <p className="text-muted">{departmentLabel(a.department)}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3">
          <Info label="Produit" value={PRODUCTS[a.product]} />
          <Info label="Logement" value={HOUSING[a.housing_type]} />
          <Info label="Propriétaire" value={a.is_owner ? "Oui" : "Non"} />
          <Info label="Revenus" value={INCOME[a.income_bracket]} />
          {a.energy_bill_monthly != null ? <Info label="Facture énergie" value={`${a.energy_bill_monthly} € / mois`} /> : null}
          <Info label="Origine" value={a.origin === "autre" ? `Autre : ${a.origin_details}` : ORIGINS[a.origin]} />
        </dl>
        {a.notes ? <p className="whitespace-pre-wrap border-t border-line pt-3">{a.notes}</p> : null}
        <p className="border-t border-line pt-3 text-lg font-semibold text-brand">
          {a.commission ? `Commission proposée : ${a.commission}` : "Commission à discuter"}
        </p>
        <p className="text-sm text-muted">
          Publié par {a.publisher?.name}
          {a.publisher?.status === "verified" ? <span className="text-brand"> ✓ vérifié</span> : null}
          {" · "}<ReliabilityBadge r={reliability.get(a.company_id)} />
          {a.taker ? <><br />Pris par {a.taker.name} · <ReliabilityBadge r={reliability.get(a.taker.id)} /></> : null}
        </p>
        <p className="text-sm text-muted">
          Consentement du client : {CONSENT_CHANNELS[a.consent_channel].toLowerCase()}, le{" "}
          {new Date(a.consent_at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}, accepte d&apos;être recontacté par un autre pro.
        </p>
        {a.outcome ? <p className="font-semibold">Résultat : {OUTCOMES[a.outcome]}</p> : null}
        {a.status === "cancelled" && a.cancel_reason ? <p className="text-muted">Annulé : {a.cancel_reason}</p> : null}
      </Card>

      {claimBlock}

      {contact ? (
        <Card className="flex flex-col gap-3 border-brand/60">
          <h2 className="text-xl font-bold">Client</h2>
          <p className="text-lg font-semibold">{contact.name}</p>
          <p>{contact.address}</p>
          {contact.email ? <p className="break-all text-muted">{contact.email}</p> : null}
          {taken ? (
            <div className="grid grid-cols-3 gap-2">
              <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="flex min-h-14 flex-col items-center justify-center rounded-xl bg-brand font-semibold text-brand-ink"><span aria-hidden="true">📞</span><span className="text-sm">Appeler</span></a>
              <a href={`sms:${contact.phone.replace(/[^\d+]/g, "")}`} className="flex min-h-14 flex-col items-center justify-center rounded-xl bg-surface-2 font-semibold"><span aria-hidden="true">💬</span><span className="text-sm">SMS</span></a>
              <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex min-h-14 flex-col items-center justify-center rounded-xl bg-surface-2 font-semibold"><span aria-hidden="true">📍</span><span className="text-sm">Itinéraire</span></a>
            </div>
          ) : (
            <p className="text-muted">{contact.phone}</p>
          )}
          <p className="text-sm text-muted">Coordonnées supprimées automatiquement 90 jours après le RDV.</p>
        </Card>
      ) : contactPurged ? (
        <Card><p className="text-muted">Les coordonnées du client ont été supprimées (90 jours après le RDV).</p></Card>
      ) : !participant && a.status === "open" ? (
        <Card><p className="text-muted">🔒 Nom, téléphone et adresse du client s&apos;affichent dès que tu prends le RDV.</p></Card>
      ) : null}

      {participant && a.claimed_by_company ? (
        <Chat
          parent={{ kind: "appointment", id: a.id }}
          myCompanyId={viewer.company.id}
          initial={messages ?? []}
          names={names}
          readOnly={a.status === "cancelled"}
        />
      ) : null}

      {participant ? (
        <section className="flex flex-col gap-2" aria-label="Actions">
          {a.status === "claimed" && !past ? <ReschedulePanel id={a.id} date={parts.date} time={parts.time} /> : null}
          {taken && a.status === "claimed" && past ? <OutcomePanel id={a.id} /> : null}
          {taken && a.status === "claimed" && !past ? <ReleasePanel id={a.id} /> : null}
          {mine && (a.status === "open" || (a.status === "claimed" && !past)) ? <CancelPanel id={a.id} /> : null}
          {a.claimed_by_company ? <ReportPanel id={a.id} canReportNoShow={mine && past} /> : null}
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
