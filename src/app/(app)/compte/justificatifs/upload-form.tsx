"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { RGE_QUALIFICATIONS } from "@/lib/domain/documents";
import type { DocumentType } from "@/lib/domain/labels";
import { recordDocumentAction } from "../actions";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic";

export function UploadForm({
  companyId,
  type,
  dateMode,
}: {
  companyId: string;
  type: DocumentType;
  dateMode: "issued" | "expires";
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState("");
  const [qualif, setQualif] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Choisis le fichier, ou prends le document en photo.");
    if (file.size > MAX_BYTES) return setError("Le fichier dépasse 10 Mo. Envoie un PDF ou une photo plus légère.");
    if (!date) return setError(dateMode === "issued" ? "Indique la date de délivrance." : "Indique la date de fin de validité.");
    if (type === "rge" && !qualif) return setError("Choisis ta qualification RGE.");

    setBusy(true);
    const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${companyId}/${type}-${crypto.randomUUID()}.${ext}`;
    const { error: upErr } = await createClient().storage.from("documents").upload(path, file, {
      contentType: file.type || undefined,
      upsert: false,
    });
    if (upErr) {
      setBusy(false);
      return setError("L'envoi du fichier a échoué. Vérifie ta connexion et réessaie (PDF, JPG ou PNG, 10 Mo max).");
    }
    const res = await recordDocumentAction({
      type,
      storagePath: path,
      fileName: file.name.slice(0, 200),
      date,
      rgeQualification: qualif || undefined,
    });
    setBusy(false);
    if (res?.error) return setError(res.error);
    router.push("/compte?document=envoye#justificatifs");
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {error ? <Banner tone="bad" title={error} /> : null}

      <Field label="Le document" htmlFor="file" hint="PDF ou photo bien lisible, 10 Mo maximum.">
        <input
          id="file"
          type="file"
          accept={ACCEPT}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block w-full rounded-xl border border-dashed border-line bg-surface-2 p-4 text-muted file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:font-semibold file:text-brand-ink"
        />
      </Field>

      <Field
        label={dateMode === "issued" ? "Date de délivrance" : "Date de fin de validité"}
        htmlFor="date"
        hint={dateMode === "issued" ? "La date imprimée sur le document." : "On te prévient 30 jours avant."}
      >
        <input id="date" type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>

      {type === "rge" ? (
        <Field label="Qualification RGE" htmlFor="qualif">
          <select id="qualif" className={inputClass} value={qualif} onChange={(e) => setQualif(e.target.value)}>
            <option value="">Choisir…</option>
            {RGE_QUALIFICATIONS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <Button type="submit" disabled={busy}>
        {busy ? "Envoi…" : "Envoyer le document"}
      </Button>
    </form>
  );
}
