"use client";

import { useActionState, useRef, useState } from "react";
import { createCompanyAction, lookupSirenAction, type FormState } from "./actions";
import type { SirenInfo } from "@/lib/verification/siren-lookup";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { DepartmentPicker } from "@/components/department-picker";
import { COMPANY_TYPES, PRODUCTS } from "@/lib/domain/labels";

export function CompanyForm({ termsVersion, defaultName }: { termsVersion: string; defaultName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createCompanyAction, null);
  const fe = state?.fieldErrors ?? {};
  const v = state?.values ?? {};
  const [siren, setSiren] = useState<SirenInfo | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  async function onSirenBlur(value: string) {
    const info = await lookupSirenAction(value);
    setSiren(info);
    if (info?.found && info.name && nameRef.current && !nameRef.current.value.trim()) nameRef.current.value = info.name;
  }

  return (
    <form action={action} key={JSON.stringify(v)} className="flex flex-col gap-6" noValidate>
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}

      <Field label="Ton nom et prénom" htmlFor="fullName" error={fe.fullName}>
        <input id="fullName" name="fullName" className={inputClass} autoComplete="name" defaultValue={v.fullName ?? defaultName} />
      </Field>

      <Field label="SIREN" htmlFor="siren" hint="9 chiffres, en haut de ton Kbis." error={fe.siren}>
        <input
          id="siren"
          name="siren"
          inputMode="numeric"
          className={inputClass}
          placeholder="123 456 789"
          defaultValue={v.siren}
          onBlur={(e) => void onSirenBlur(e.target.value)}
        />
      </Field>
      {siren?.found ? (
        <p className={`-mt-4 text-sm ${siren.active ? "text-brand" : "text-danger"}`} role="status">
          {siren.active ? `✓ Trouvée : ${siren.name ?? ""}` : "Cette entreprise est fermée dans l'annuaire officiel : l'inscription sera refusée."}
        </p>
      ) : siren && !siren.found ? (
        <p className="-mt-4 text-sm text-warning" role="status">SIREN introuvable dans l&apos;annuaire officiel : vérifie-le.</p>
      ) : null}

      <Field label="Raison sociale" htmlFor="name" error={fe.name}>
        <input ref={nameRef} id="name" name="name" className={inputClass} autoComplete="organization" defaultValue={v.name} />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-semibold">Ton activité</legend>
        {Object.entries(COMPANY_TYPES).map(([value, t]) => (
          <label key={value} className="flex min-h-12 items-start gap-3 rounded-xl border border-line bg-surface p-3 has-[:checked]:border-brand">
            <input type="radio" name="type" value={value} defaultChecked={v.type === value} className="mt-1 size-5 accent-[var(--brand)]" />
            <span>
              <span className="font-semibold">{t.label}</span>
              <span className="block text-sm text-muted">{t.help}</span>
            </span>
          </label>
        ))}
        {fe.type ? <p className="text-sm text-danger" role="alert">{fe.type}</p> : null}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-semibold">Produits</legend>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(PRODUCTS).map(([value, label]) => (
            <label key={value} className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-surface px-3 has-[:checked]:border-brand">
              <input type="checkbox" name="products" value={value} defaultChecked={v.products?.includes(value)} className="size-5 accent-[var(--brand)]" />
              {label}
            </label>
          ))}
        </div>
        {fe.products ? <p className="text-sm text-danger" role="alert">{fe.products}</p> : null}
      </fieldset>

      <Field
        label="Départements où tu travailles"
        htmlFor="departments"
        hint="Tu recevras les RDV de ces départements. Modifiable plus tard."
        error={fe.departments}
      >
        <DepartmentPicker id="departments" name="departments" defaultValue={v.departments} />
      </Field>

      <Field label="Téléphone de l'entreprise (facultatif)" htmlFor="phone">
        <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" className={inputClass} defaultValue={v.phone} />
      </Field>

      <input type="hidden" name="termsVersion" value={termsVersion} />
      <label className="flex items-start gap-3">
        <input type="checkbox" name="terms" value="1" className="mt-1 size-5 accent-[var(--brand)]" />
        <span>
          J&apos;accepte les{" "}
          <a href="/cgu" target="_blank" className="underline">
            conditions générales d&apos;utilisation
          </a>{" "}
          et la{" "}
          <a href="/confidentialite" target="_blank" className="underline">
            politique de confidentialité
          </a>
          .
        </span>
      </label>
      {fe.terms ? <p className="-mt-4 text-sm text-danger" role="alert">{fe.terms}</p> : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Création…" : "Créer mon entreprise"}
      </Button>
    </form>
  );
}
