"use client";

import { useActionState } from "react";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { DepartmentPicker } from "@/components/department-picker";
import { inviteMemberAction, updateDepartmentsAction, type ActionResult } from "./actions";

export function DepartmentsForm({ defaultValue }: { defaultValue: string[] }) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(updateDepartmentsAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}
      {state?.ok ? <Banner tone="ok" title="Départements enregistrés." /> : null}
      <DepartmentPicker id="deps" name="departments" defaultValue={defaultValue} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Enregistrement…" : "Enregistrer les départements"}
      </Button>
    </form>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(inviteMemberAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}
      {state?.ok ? <Banner tone="ok" title="Invitation créée. Ton collègue se connecte avec cet e-mail pour rejoindre l'entreprise." /> : null}
      <Field label="Inviter un collègue" htmlFor="invite-email">
        <input id="invite-email" name="email" type="email" inputMode="email" className={inputClass} placeholder="collegue@entreprise.fr" />
      </Field>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Invitation…" : "Inviter"}
      </Button>
    </form>
  );
}
