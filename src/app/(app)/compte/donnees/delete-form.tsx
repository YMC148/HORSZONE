"use client";

import { useActionState } from "react";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { deleteAccountAction, type DeleteState } from "./actions";

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteAccountAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state?.error ? <Banner tone="bad" title={state.error} /> : null}
      <Field label="Tape SUPPRIMER pour confirmer" htmlFor="confirm" hint="C'est définitif.">
        <input id="confirm" name="confirm" autoComplete="off" className={inputClass} />
      </Field>
      <Button type="submit" variant="danger" disabled={pending}>{pending ? "Suppression…" : "Supprimer définitivement mon compte"}</Button>
    </form>
  );
}
