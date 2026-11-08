"use client";

import { useActionState, useState } from "react";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { cancelAction, outcomeAction, releaseAction, reportAction, rescheduleAction, type SimpleResult } from "@/app/(app)/rdv/actions";

type Action = (p: SimpleResult, fd: FormData) => Promise<SimpleResult>;

/** Collapsible panel holding one form; shows the server's answer. */
export function Panel({ title, action, id, children, submit, danger }: {
  title: string; action: Action; id: string; children: React.ReactNode; submit: string; danger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<SimpleResult, FormData>(action, null);
  return (
    <div className="rounded-2xl border border-line bg-surface">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-14 w-full items-center justify-between px-4 text-left font-semibold">
        {title}
        <span aria-hidden>{open ? "−" : "+"}</span>
      </button>
      {state?.ok ? <div className="px-4 pb-4"><Banner tone="ok" title={state.ok} /></div> : null}
      {open && !state?.ok ? (
        <form action={formAction} className="flex flex-col gap-3 border-t border-line p-4">
          {state?.error ? <Banner tone="bad" title={state.error} /> : null}
          <input type="hidden" name="id" value={id} />
          {children}
          <Button type="submit" variant={danger ? "danger" : "primary"} disabled={pending}>{pending ? "…" : submit}</Button>
        </form>
      ) : null}
    </div>
  );
}

export function ReschedulePanel({ id, date, time }: { id: string; date: string; time: string }) {
  return (
    <Panel title="Déplacer le RDV (d'un commun accord)" action={rescheduleAction} id={id} submit="Enregistrer la nouvelle date">
      <p className="text-sm text-muted">Mettez-vous d&apos;accord dans la discussion avant de changer la date.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nouvelle date" htmlFor="r-date"><input id="r-date" name="date" type="date" defaultValue={date} className={inputClass} /></Field>
        <Field label="Heure" htmlFor="r-time"><input id="r-time" name="time" type="time" step={900} defaultValue={time} className={inputClass} /></Field>
      </div>
    </Panel>
  );
}

export function ReleasePanel({ id }: { id: string }) {
  return (
    <Panel title="Je ne peux plus y aller" action={releaseAction} id={id} submit="Rendre le RDV" danger>
      <p className="text-sm text-muted">Le RDV redevient disponible pour les autres pros. Préviens le plus tôt possible.</p>
      <Field label="Pourquoi ?" htmlFor="rel-reason"><input id="rel-reason" name="reason" className={inputClass} /></Field>
    </Panel>
  );
}

export function CancelPanel({ id }: { id: string }) {
  return (
    <Panel title="Annuler le RDV" action={cancelAction} id={id} submit="Annuler le RDV" danger>
      <Field label="Motif (le preneur le verra)" htmlFor="c-reason"><input id="c-reason" name="reason" className={inputClass} placeholder="Ex. : le client a annulé" /></Field>
    </Panel>
  );
}

export function OutcomePanel({ id }: { id: string }) {
  return (
    <Panel title="Comment s'est passé le RDV ?" action={outcomeAction} id={id} submit="Valider">
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Résultat</legend>
        {[["signe", "Signé 🎉"], ["honore", "Honoré"], ["client_absent", "Client absent"], ["fausses_infos", "Fausses infos"]].map(([v, l]) => (
          <label key={v} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand">
            <input type="radio" name="outcome" value={v} className="size-5 accent-[var(--brand)]" /> {l}
          </label>
        ))}
      </fieldset>
      <Field label="Détails (obligatoire si problème)" htmlFor="o-details"><textarea id="o-details" name="details" rows={2} className={`${inputClass} py-3`} /></Field>
    </Panel>
  );
}

export function ReportPanel({ id, canReportNoShow }: { id: string; canReportNoShow: boolean }) {
  return (
    <Panel title="Signaler un problème" action={reportAction} id={id} submit="Envoyer le signalement" danger>
      <Field label="Motif" htmlFor="rp-kind">
        <select id="rp-kind" name="kind" className={inputClass} defaultValue="">
          <option value="">Choisir…</option>
          {canReportNoShow ? <option value="rdv_non_honore">Le preneur n&apos;est pas allé au RDV</option> : null}
          <option value="comportement">Comportement</option>
          <option value="autre">Autre</option>
        </select>
      </Field>
      <Field label="Explique ce qui s'est passé" htmlFor="rp-details"><textarea id="rp-details" name="details" rows={3} className={`${inputClass} py-3`} /></Field>
      <p className="text-sm text-muted">L&apos;admin examine chaque signalement avant toute sanction.</p>
    </Panel>
  );
}
