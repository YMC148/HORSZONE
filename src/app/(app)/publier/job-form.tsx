"use client";

import { useActionState, useState } from "react";
import { publishJobAction, type FormState } from "../chantiers/actions";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { DEPARTMENTS } from "@/lib/domain/departments";
import { AIDS, BUILDINGS, JOB_TYPES, RANKS } from "@/lib/domain/labels";
import { subcontractingRankError } from "@/lib/domain/subcontracting";

function departmentFromPostalCode(cp: string): string | null {
  if (!/^\d{5}$/.test(cp)) return null;
  if (cp.startsWith("97")) return cp.slice(0, 3);
  if (cp.startsWith("20")) return Number(cp) < 20200 ? "2A" : "2B";
  return cp.slice(0, 2);
}

export function JobForm({
  defaults,
  proposedTo,
}: {
  defaults: { dateFrom: string; dateTo: string; department: string; minDate: string };
  proposedTo?: { id: string; name: string } | null;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(publishJobAction, null);
  const v = (state?.values ?? {}) as Record<string, string | string[] | undefined>;
  const s = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : undefined);
  const fe = state?.fieldErrors ?? {};
  const [department, setDepartment] = useState(s("department") ?? defaults.department);
  const [aided, setAided] = useState(s("isAided") ?? "non");
  const [building, setBuilding] = useState(s("buildingType") ?? "maison_individuelle");
  const [rank, setRank] = useState(s("publisherRank") ?? "0");
  const rankError = subcontractingRankError(aided === "oui", building, Number(rank));

  return (
    <form action={action} key={JSON.stringify(v)} className="flex flex-col gap-6" noValidate>
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}
      {proposedTo ? (
        <Banner tone="ok" title={`Proposition directe à ${proposedTo.name}`}>Seule cette équipe verra et pourra prendre ce chantier.</Banner>
      ) : null}
      {proposedTo ? <input type="hidden" name="proposedTo" value={proposedTo.id} /> : null}

      <Section title="La pose">
        <Radios name="jobType" legend="Type de pose" options={JOB_TYPES} defaultValue={s("jobType")} error={fe.jobType} />
        <Field label="Puissance ou modèle" htmlFor="powerOrModel" error={fe.powerOrModel} hint="Ex. : 9 kWc, 20 panneaux · PAC 11 kW Daikin">
          <input id="powerOrModel" name="powerOrModel" defaultValue={s("powerOrModel")} className={inputClass} />
        </Field>
        <Radios name="materialProvided" legend="Matériel fourni par toi ?" options={{ oui: "Oui, fourni", non: "Non, à fournir par l'équipe" }} defaultValue={s("materialProvided") ?? "oui"} error={fe.materialProvided} />
      </Section>

      <Section title="Où et quand">
        <div className="grid grid-cols-[2fr_3fr] gap-3">
          <Field label="Code postal" htmlFor="postalCode" error={fe.postalCode}>
            <input id="postalCode" name="postalCode" inputMode="numeric" maxLength={5} defaultValue={s("postalCode")} className={inputClass}
              onChange={(e) => { const d = departmentFromPostalCode(e.target.value); if (d) setDepartment(d); }} />
          </Field>
          <Field label="Ville" htmlFor="city" error={fe.city}>
            <input id="city" name="city" defaultValue={s("city")} className={inputClass} />
          </Field>
        </div>
        <Field label="Département" htmlFor="department" error={fe.department}>
          <select id="department" name="department" value={department} onChange={(e) => setDepartment(e.target.value)} className={inputClass}>
            <option value="">Choisir…</option>
            {DEPARTMENTS.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="À partir du" htmlFor="dateFrom" error={fe.dateFrom}>
            <input id="dateFrom" name="dateFrom" type="date" min={defaults.minDate} defaultValue={s("dateFrom") ?? defaults.dateFrom} className={inputClass} />
          </Field>
          <Field label="Au plus tard le" htmlFor="dateTo" error={fe.dateTo}>
            <input id="dateTo" name="dateTo" type="date" min={defaults.minDate} defaultValue={s("dateTo") ?? defaults.dateTo} className={inputClass} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Durée (jours)" htmlFor="durationDays" error={fe.durationDays}>
            <input id="durationDays" name="durationDays" inputMode="decimal" defaultValue={s("durationDays") ?? "1"} className={inputClass} />
          </Field>
          <Field label="Prix au forfait (€ HT)" htmlFor="priceEur" error={fe.priceEur}>
            <input id="priceEur" name="priceEur" inputMode="numeric" defaultValue={s("priceEur")} className={inputClass} />
          </Field>
        </div>
      </Section>

      <Section title="Aide publique et sous-traitance">
        <fieldset>
          <legend className="mb-1.5 font-semibold">Chantier financé par une aide publique ?</legend>
          <div className="flex gap-2">
            {[["oui", "Oui"], ["non", "Non"]].map(([k, l]) => (
              <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
                <input type="radio" name="isAided" value={k} checked={aided === k} onChange={() => setAided(k)} className="size-5 accent-[var(--brand)]" /> {l}
              </label>
            ))}
          </div>
        </fieldset>
        {aided === "oui" ? (
          <fieldset>
            <legend className="mb-1.5 font-semibold">Quelle aide ?</legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(AIDS).map(([k, l]) => (
                <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand">
                  <input type="checkbox" name="aidTypes" value={k} defaultChecked={Array.isArray(v.aidTypes) && v.aidTypes.includes(k)} className="size-5 accent-[var(--brand)]" /> {l}
                </label>
              ))}
            </div>
            {fe.aidTypes ? <p className="mt-1 text-sm text-danger" role="alert">{fe.aidTypes}</p> : null}
            <p className="mt-2 text-sm text-muted">Seules les équipes avec un RGE valide pour ce type de pose pourront le prendre.</p>
          </fieldset>
        ) : null}
        <fieldset>
          <legend className="mb-1.5 font-semibold">Bâtiment</legend>
          <div className="flex flex-wrap gap-2">
            {Object.entries(BUILDINGS).map(([k, l]) => (
              <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
                <input type="radio" name="buildingType" value={k} checked={building === k} onChange={() => setBuilding(k)} className="size-5 accent-[var(--brand)]" /> {l}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Ton rang de sous-traitance" htmlFor="publisherRank" error={fe.publisherRank}>
          <select id="publisherRank" name="publisherRank" value={rank} onChange={(e) => setRank(e.target.value)} className={inputClass}>
            {Object.entries(RANKS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        {rankError ? <Banner tone="bad" title="Ce chantier ne peut pas être publié">{rankError}</Banner> : null}
      </Section>

      <Section title="Précisions">
        <Field label="Notes (facultatif)" htmlFor="notes" hint="Pas de nom ni de coordonnées du client : tout le monde voit ce champ.">
          <textarea id="notes" name="notes" rows={3} maxLength={1000} defaultValue={s("notes")} className={`${inputClass} py-3`} />
        </Field>
      </Section>

      <p className="text-sm text-muted">
        Sous-traitance au forfait : l&apos;équipe qui prend le chantier dirige et encadre ses propres poseurs. Hors Zone n&apos;est pas partie au contrat.
      </p>
      <Button type="submit" disabled={pending || Boolean(rankError)} className="sticky bottom-24 shadow-lg shadow-black/50">
        {pending ? "Publication…" : "Publier le chantier"}
      </Button>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
      <legend className="px-1 text-lg font-bold">{title}</legend>
      {children}
    </fieldset>
  );
}

function Radios({ name, legend, options, defaultValue, error }: { name: string; legend: string; options: Record<string, string>; defaultValue?: string; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([k, l]) => (
          <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand has-[:checked]:bg-brand/10">
            <input type="radio" name={name} value={k} defaultChecked={defaultValue === k} className="size-5 accent-[var(--brand)]" /> {l}
          </label>
        ))}
      </div>
      {error ? <p className="mt-1 text-sm text-danger" role="alert">{error}</p> : null}
    </fieldset>
  );
}
