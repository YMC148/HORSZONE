"use client";

import { useActionState, useState } from "react";
import { publishAppointmentAction, type PublishState } from "../rdv/actions";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { DEPARTMENTS } from "@/lib/domain/departments";
import { CONSENT_CHANNELS, HOUSING, INCOME, ORIGINS, PRODUCTS } from "@/lib/domain/labels";

type Defaults = { date: string; time: string; department: string; consentDate: string; origin: string; consentChannel: string };

function departmentFromPostalCode(cp: string): string | null {
  if (!/^\d{5}$/.test(cp)) return null;
  if (cp.startsWith("97")) return cp.slice(0, 3);
  if (cp.startsWith("20")) return Number(cp) < 20200 ? "2A" : "2B";
  return cp.slice(0, 2);
}

export function PublishForm({ defaults, maxDate }: { defaults: Defaults; maxDate: string }) {
  const [state, action, pending] = useActionState<PublishState, FormData>(publishAppointmentAction, null);
  const v = state?.values ?? {};
  const fe = state?.fieldErrors ?? {};
  const [department, setDepartment] = useState(v.department ?? defaults.department);
  const [origin, setOrigin] = useState(v.origin ?? defaults.origin);
  const detailsError = Boolean(fe.bill || fe.housing || fe.isOwner);

  return (
    <form action={action} key={JSON.stringify(v)} className="flex flex-col gap-6" noValidate>
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}

      <Section title="Quand et où">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" htmlFor="date" error={fe.date}>
            <input id="date" name="date" type="date" min={defaults.consentDate} max={maxDate} defaultValue={v.date ?? defaults.date} className={inputClass} />
          </Field>
          <Field label="Heure" htmlFor="time" error={fe.time}>
            <input id="time" name="time" type="time" step={900} defaultValue={v.time ?? defaults.time} className={inputClass} />
          </Field>
        </div>
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <Field label="Code postal" htmlFor="postalCode" error={fe.postalCode}>
            <input
              id="postalCode"
              name="postalCode"
              inputMode="numeric"
              maxLength={5}
              defaultValue={v.postalCode}
              className={inputClass}
              onChange={(e) => {
                const d = departmentFromPostalCode(e.target.value);
                if (d) setDepartment(d);
              }}
            />
          </Field>
          <Field label="Ville" htmlFor="city" error={fe.city}>
            <input id="city" name="city" defaultValue={v.city} className={inputClass} autoComplete="address-level2" />
          </Field>
        </div>
        <Field label="Département" htmlFor="department" error={fe.department}>
          <select id="department" name="department" value={department} onChange={(e) => setDepartment(e.target.value)} className={inputClass}>
            <option value="">Choisir…</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.code} value={d.code}>{d.code} · {d.name}</option>
            ))}
          </select>
        </Field>
      </Section>

      <Section title="Le projet">
        <Radios name="product" legend="Produit" options={PRODUCTS} defaultValue={v.product} error={fe.product} />
      </Section>

      <Section title="Le client" hint="Chiffré et caché jusqu'à la prise. Supprimé 90 jours après le RDV.">
        <Field label="Nom" htmlFor="clientName" error={fe.clientName}>
          <input id="clientName" name="clientName" defaultValue={v.clientName} className={inputClass} autoComplete="off" />
        </Field>
        <Field label="Téléphone" htmlFor="clientPhone" error={fe.clientPhone}>
          <input id="clientPhone" name="clientPhone" type="tel" inputMode="tel" defaultValue={v.clientPhone} className={inputClass} autoComplete="off" />
        </Field>
        <Field label="Adresse du RDV" htmlFor="clientAddress" error={fe.clientAddress}>
          <input id="clientAddress" name="clientAddress" defaultValue={v.clientAddress} className={inputClass} autoComplete="off" />
        </Field>
        <Field label="E-mail (facultatif)" htmlFor="clientEmail" error={fe.clientEmail}>
          <input id="clientEmail" name="clientEmail" type="email" inputMode="email" defaultValue={v.clientEmail} className={inputClass} autoComplete="off" />
        </Field>
      </Section>

      <Section title="Origine et consentement" hint="Obligatoire : le démarchage est interdit dans la rénovation énergétique.">
        <Field label="D'où vient ce RDV ?" htmlFor="origin" error={fe.origin}>
          <select id="origin" name="origin" value={origin} onChange={(e) => setOrigin(e.target.value)} className={inputClass}>
            <option value="">Choisir…</option>
            {Object.entries(ORIGINS).map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </Field>
        {origin === "autre" ? (
          <Field label="Précise l'origine" htmlFor="originDetails" error={fe.originDetails}>
            <input id="originDetails" name="originDetails" defaultValue={v.originDetails} className={inputClass} />
          </Field>
        ) : null}
        <div className="grid grid-cols-1 gap-3">
          <Field label="Date de l'accord du client" htmlFor="consentDate" error={fe.consentDate}>
            <input id="consentDate" name="consentDate" type="date" max={defaults.consentDate} defaultValue={v.consentDate ?? defaults.consentDate} className={inputClass} />
          </Field>
          <Field label="Comment a-t-il donné son accord ?" htmlFor="consentChannel" error={fe.consentChannel}>
            <select id="consentChannel" name="consentChannel" defaultValue={v.consentChannel ?? defaults.consentChannel} className={inputClass}>
              <option value="">Choisir…</option>
              {Object.entries(CONSENT_CHANNELS).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </Field>
        </div>
        <label className={`flex items-start gap-3 rounded-xl border p-3 ${fe.consentThirdParty ? "border-danger" : "border-line"}`}>
          <input type="checkbox" name="consentThirdParty" value="oui" defaultChecked={v.consentThirdParty === "oui"} className="mt-1 size-6 shrink-0 accent-[var(--brand)]" />
          <span>Le client a accepté d&apos;être recontacté par un autre professionnel.</span>
        </label>
        {fe.consentThirdParty ? <p className="-mt-2 text-sm text-danger" role="alert">{fe.consentThirdParty}</p> : null}
      </Section>

      <details open={detailsError} className="group rounded-2xl border border-line bg-surface">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
          <span>
            <span className="block font-bold">Plus de détails</span>
            <span className="block text-sm text-muted">Logement, revenus, notes, commission (facultatif)</span>
          </span>
          <span aria-hidden="true" className="text-xl text-muted transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-4 px-4 pb-4">
          <Radios name="housing" legend="Logement" options={HOUSING} defaultValue={v.housing ?? "maison"} error={fe.housing} />
          <Radios name="isOwner" legend="Propriétaire ?" options={{ oui: "Oui", non: "Non" }} defaultValue={v.isOwner ?? "oui"} error={fe.isOwner} />
          <Field label="Revenu fiscal (tranche)" htmlFor="income">
            <select id="income" name="income" defaultValue={v.income ?? "inconnu"} className={inputClass}>
              {Object.entries(INCOME).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </Field>
          <Field label="Facture d'énergie (€ / mois)" htmlFor="bill" error={fe.bill}>
            <input id="bill" name="bill" inputMode="numeric" defaultValue={v.bill} className={inputClass} placeholder="150" />
          </Field>
          <Field label="Notes" htmlFor="notes" hint="Pas de nom ni de téléphone ici : tout le monde voit ce champ.">
            <textarea id="notes" name="notes" rows={2} maxLength={1000} defaultValue={v.notes} className={`${inputClass} py-3`} />
          </Field>
          <Field label="Commission proposée (visible par tous)" htmlFor="commission" hint="Ex. : 300 € si signé. Vous l'ajusterez ensemble dans la discussion.">
            <input id="commission" name="commission" defaultValue={v.commission} maxLength={200} className={inputClass} />
          </Field>
        </div>
      </details>

      <Button type="submit" disabled={pending} className="sticky bottom-24 shadow-lg shadow-black/50">
        {pending ? "Publication…" : "Publier le RDV"}
      </Button>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
      <legend className="px-1 text-lg font-bold">{title}</legend>
      {hint ? <p className="-mt-2 text-sm text-muted">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

function Radios({
  name, legend, options, defaultValue, error,
}: {
  name: string; legend: string; options: Record<string, string>; defaultValue?: string; error?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([k, l]) => (
          <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="radio" name={name} value={k} defaultChecked={defaultValue === k} className="size-5 accent-[var(--brand)]" />
            {l}
          </label>
        ))}
      </div>
      {error ? <p className="mt-1 text-sm text-danger" role="alert">{error}</p> : null}
    </fieldset>
  );
}
