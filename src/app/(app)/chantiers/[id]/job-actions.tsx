"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { Panel } from "@/components/manage-panels";
import { advanceJobAction, cancelJobAction, confirmClientInformedAction, releaseJobAction, reportJobAction } from "../actions";

function useStep() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const runStep = (fn: () => Promise<{ error?: string } | null>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res?.error) setError(res.error);
      router.refresh();
    });
  return { pending, error, runStep };
}

export function ClientInformedReminder({ id }: { id: string }) {
  const { pending, error, runStep } = useStep();
  return (
    <Banner
      tone="wait"
      title="Rappel : informe ton client de la sous-traitance"
      action={<Button disabled={pending} onClick={() => runStep(() => confirmClientInformedAction(id))}>J&apos;ai informé mon client</Button>}
    >
      Avant la signature, ton client doit savoir que la pose est réalisée par une entreprise sous-traitante. L&apos;équipe ne peut pas
      démarrer tant que tu ne l&apos;as pas confirmé.
      {error ? <span className="mt-2 block text-danger">{error}</span> : null}
    </Banner>
  );
}

export function StartButton({ id, blocked }: { id: string; blocked: boolean }) {
  const { pending, error, runStep } = useStep();
  return (
    <div className="flex flex-col gap-2">
      {error ? <Banner tone="bad" title={error} /> : null}
      <Button disabled={pending || blocked} onClick={() => runStep(() => advanceJobAction(id, "in_progress"))}>Démarrer le chantier</Button>
      {blocked ? <p className="text-center text-sm text-muted">En attente : le donneur d&apos;ordre doit confirmer avoir informé son client.</p> : null}
    </div>
  );
}

export function FinishForm({ id, companyId }: { id: string; companyId: string }) {
  const { pending, error, runStep } = useStep();
  const [files, setFiles] = useState<File[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function finish() {
    setUploadError(null);
    if (!files.length) return setUploadError("Ajoute au moins une photo du chantier terminé.");
    const supabase = createClient();
    const paths: string[] = [];
    for (const f of files.slice(0, 12)) {
      const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${companyId}/chantier-${id}-${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("photos").upload(path, f, { contentType: f.type || undefined });
      if (error) return setUploadError("Une photo n'a pas pu être envoyée (JPG ou PNG, 8 Mo max). Réessaie.");
      paths.push(path);
    }
    runStep(() => advanceJobAction(id, "finished", paths));
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
      <p className="font-semibold">Chantier terminé ?</p>
      {error || uploadError ? <Banner tone="bad" title={(uploadError ?? error)!} /> : null}
      <Field label="Photos de fin de chantier" htmlFor="photos" hint="Jusqu'à 12 photos.">
        <input id="photos" type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])}
          className="block w-full rounded-xl border border-dashed border-line bg-surface-2 p-4 text-muted file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:font-semibold file:text-brand-ink" />
      </Field>
      <Button disabled={pending} onClick={finish}>{pending ? "Envoi…" : "Déclarer le chantier terminé"}</Button>
    </div>
  );
}

export function AcceptButton({ id }: { id: string }) {
  const { pending, error, runStep } = useStep();
  return (
    <div className="flex flex-col gap-2">
      {error ? <Banner tone="bad" title={error} /> : null}
      <Button disabled={pending} onClick={() => runStep(() => advanceJobAction(id, "accepted"))}>Réceptionner le chantier</Button>
    </div>
  );
}

export function ReleaseJobPanel({ id }: { id: string }) {
  return (
    <Panel title="Je ne peux plus faire ce chantier" action={releaseJobAction} id={id} submit="Rendre le chantier" danger>
      <p className="text-sm text-muted">Le chantier redevient disponible pour les autres équipes.</p>
      <Field label="Pourquoi ?" htmlFor="rj-reason"><input id="rj-reason" name="reason" className={inputClass} /></Field>
    </Panel>
  );
}

export function CancelJobPanel({ id }: { id: string }) {
  return (
    <Panel title="Annuler le chantier" action={cancelJobAction} id={id} submit="Annuler le chantier" danger>
      <Field label="Motif (l'équipe le verra)" htmlFor="cj-reason"><input id="cj-reason" name="reason" className={inputClass} /></Field>
    </Panel>
  );
}

export function ReportJobPanel({ id }: { id: string }) {
  return (
    <Panel title="Signaler un problème" action={reportJobAction} id={id} submit="Envoyer le signalement" danger>
      <Field label="Motif" htmlFor="rpj-kind">
        <select id="rpj-kind" name="kind" defaultValue="" className={inputClass}>
          <option value="">Choisir…</option>
          <option value="comportement">Comportement / chantier non réalisé</option>
          <option value="autre">Autre</option>
        </select>
      </Field>
      <Field label="Explique ce qui s'est passé" htmlFor="rpj-details"><textarea id="rpj-details" name="details" rows={3} className={`${inputClass} py-3`} /></Field>
      <p className="text-sm text-muted">L&apos;admin examine chaque signalement avant toute sanction.</p>
    </Panel>
  );
}
