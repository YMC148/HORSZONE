"use client";

import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { Banner, Button, Field, inputClass } from "@/components/ui";
import { JOB_TYPES } from "@/lib/domain/labels";
import { saveCrewProfileAction } from "@/app/(app)/chantiers/actions";

type Photo = { path: string; url: string };

export function CrewProfileForm({ companyId, initial }: {
  companyId: string;
  initial: { installers: number; vehicles: number; jobTypes: string[]; certifications: string; description: string; photos: Photo[] };
}) {
  const [installers, setInstallers] = useState(String(initial.installers));
  const [vehicles, setVehicles] = useState(String(initial.vehicles));
  const [jobTypes, setJobTypes] = useState<string[]>(initial.jobTypes);
  const [certifications, setCertifications] = useState(initial.certifications);
  const [description, setDescription] = useState(initial.description);
  const [photos, setPhotos] = useState<Photo[]>(initial.photos);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    const supabase = createClient();
    for (const f of [...files].slice(0, 12 - photos.length)) {
      const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${companyId}/profil-${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("photos").upload(path, f, { contentType: f.type || undefined });
      if (error) return setMsg({ tone: "bad", text: "Une photo n'a pas pu être envoyée (JPG ou PNG, 8 Mo max)." });
      const { data } = await supabase.storage.from("photos").createSignedUrl(path, 3600);
      setPhotos((p) => [...p, { path, url: data?.signedUrl ?? "" }]);
    }
  }

  function save() {
    start(async () => {
      const res = await saveCrewProfileAction({
        installers: Number(installers), vehicles: Number(vehicles), jobTypes, certifications, description, photos: photos.map((p) => p.path),
      });
      setMsg(res?.error ? { tone: "bad", text: res.error } : { tone: "ok", text: res?.ok ?? "Enregistré." });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {msg ? <Banner tone={msg.tone} title={msg.text} /> : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nombre de poseurs" htmlFor="inst"><input id="inst" inputMode="numeric" value={installers} onChange={(e) => setInstallers(e.target.value)} className={inputClass} /></Field>
        <Field label="Véhicules" htmlFor="veh"><input id="veh" inputMode="numeric" value={vehicles} onChange={(e) => setVehicles(e.target.value)} className={inputClass} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Types de pose</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(JOB_TYPES).map(([k, l]) => (
            <label key={k} className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 has-[:checked]:border-brand">
              <input type="checkbox" checked={jobTypes.includes(k)} onChange={(e) => setJobTypes((t) => (e.target.checked ? [...t, k] : t.filter((x) => x !== k)))} className="size-5 accent-[var(--brand)]" /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Certifications" htmlFor="cert" hint="Tes RGE se valident dans « Mon compte » > Justificatifs.">
        <input id="cert" value={certifications} maxLength={300} onChange={(e) => setCertifications(e.target.value)} className={inputClass} placeholder="QualiPV, habilitation électrique BR…" />
      </Field>
      <Field label="Présentation" htmlFor="desc">
        <textarea id="desc" rows={4} value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} py-3`} />
      </Field>
      <Field label={`Photos de chantiers (${photos.length}/12)`} htmlFor="ph">
        <input id="ph" type="file" accept="image/*" multiple onChange={(e) => addPhotos(e.target.files)}
          className="block w-full rounded-xl border border-dashed border-line bg-surface-2 p-4 text-muted file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:font-semibold file:text-brand-ink" />
      </Field>
      {photos.length ? (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <li key={p.path} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="aspect-square w-full rounded-xl object-cover" />
              <button type="button" onClick={() => setPhotos((x) => x.filter((y) => y.path !== p.path))} className="absolute right-1 top-1 size-9 rounded-full bg-bg/90 text-lg" aria-label="Retirer la photo">✕</button>
            </li>
          ))}
        </ul>
      ) : null}
      <Button onClick={save} disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer le profil"}</Button>
    </div>
  );
}
