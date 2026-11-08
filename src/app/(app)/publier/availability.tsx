"use client";

import { useActionState } from "react";
import { addAvailabilityAction, type SimpleResult } from "../chantiers/actions";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { DEPARTMENTS } from "@/lib/domain/departments";

export function AvailabilityForm({ defaults }: { defaults: { department: string; dateFrom: string; dateTo: string; minDate: string } }) {
  const [state, action, pending] = useActionState<SimpleResult, FormData>(addAvailabilityAction, null);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4">
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}
      {state?.ok ? <Banner tone="ok" title={state.ok} /> : null}
      <Field label="Département" htmlFor="a-dep">
        <select id="a-dep" name="department" defaultValue={defaults.department} className={inputClass}>
          {DEPARTMENTS.map((d) => <option key={d.code} value={d.code}>{d.code} · {d.name}</option>)}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Libre du" htmlFor="a-from"><input id="a-from" name="dateFrom" type="date" min={defaults.minDate} defaultValue={defaults.dateFrom} className={inputClass} /></Field>
        <Field label="au" htmlFor="a-to"><input id="a-to" name="dateTo" type="date" min={defaults.minDate} defaultValue={defaults.dateTo} className={inputClass} /></Field>
      </div>
      <Field label="Précision (facultatif)" htmlFor="a-note"><input id="a-note" name="note" maxLength={300} className={inputClass} placeholder="Ex. : 2 poseurs, PV et batterie" /></Field>
      <Button type="submit" disabled={pending}>{pending ? "Publication…" : "Publier ma disponibilité"}</Button>
    </form>
  );
}
