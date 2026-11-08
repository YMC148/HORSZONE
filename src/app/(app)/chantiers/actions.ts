"use server";

import { schedulePush } from "@/lib/after-push";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, requireMember } from "@/lib/session";
import { isValidDepartment } from "@/lib/domain/departments";
import { subcontractingRankError } from "@/lib/domain/subcontracting";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string | string[]> } | null;
export type SimpleResult = { error?: string; ok?: string } | null;

const jobSchema = z
  .object({
    jobType: z.enum(["pv", "pac_air_eau", "pac_air_air", "batterie", "autre"], { message: "Choisis le type de pose." }),
    powerOrModel: z.string().trim().min(1, "Indique la puissance ou le modèle.").max(120),
    postalCode: z.string().trim().regex(/^\d{5}$/, "Code postal à 5 chiffres."),
    city: z.string().trim().min(1, "Indique la ville.").max(100),
    department: z.string().refine(isValidDepartment, "Choisis le département."),
    dateFrom: z.iso.date({ message: "Indique la date de début souhaitée." }),
    dateTo: z.iso.date({ message: "Indique la date de fin au plus tard." }),
    durationDays: z.coerce.number({ message: "Durée en jours." }).positive("Durée en jours.").max(60),
    priceEur: z.coerce.number({ message: "Prix au forfait en euros HT." }).int("Prix en euros, sans centimes.").min(50, "Prix au forfait trop bas.").max(500000),
    isAided: z.enum(["oui", "non"], { message: "Le chantier est-il financé par une aide publique ?" }),
    aidTypes: z.array(z.enum(["maprimerenov", "cee", "eco_ptz"])),
    buildingType: z.enum(["maison_individuelle", "autre"]),
    publisherRank: z.enum(["0", "1", "2"], { message: "Indique ton rang de sous-traitance." }),
    materialProvided: z.enum(["oui", "non"], { message: "Le matériel est-il fourni ?" }),
    notes: z.string().trim().max(1000).optional(),
    proposedTo: z.string().uuid().optional().or(z.literal("")),
  })
  .refine((v) => v.dateTo >= v.dateFrom, { path: ["dateTo"], message: "La date de fin doit être après le début." })
  .refine((v) => v.isAided === "non" || v.aidTypes.length > 0, { path: ["aidTypes"], message: "Coche l'aide concernée." });

export async function publishJobAction(_prev: FormState, fd: FormData): Promise<FormState> {
  schedulePush();
  await requireMember();
  const values: Record<string, string | string[]> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$")) continue;
    if (k === "aidTypes") values[k] = [...((values[k] as string[]) ?? []), String(v)];
    else values[k] = String(v);
  }
  values.aidTypes ??= [];
  const parsed = jobSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Il manque des informations : corrige les champs en rouge.", fieldErrors, values };
  }
  const v = parsed.data;
  const rankError = subcontractingRankError(v.isAided === "oui", v.buildingType, Number(v.publisherRank));
  if (rankError) return { error: rankError, fieldErrors: { publisherRank: "Rang trop élevé pour un chantier aidé." }, values };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("publish_job", {
    p_job_type: v.jobType,
    p_power_or_model: v.powerOrModel,
    p_department: v.department,
    p_city: v.city,
    p_postal_code: v.postalCode,
    p_date_from: v.dateFrom,
    p_date_to: v.dateTo,
    p_duration_days: v.durationDays,
    p_price_eur: v.priceEur,
    p_is_aided: v.isAided === "oui",
    p_aid_types: v.isAided === "oui" ? v.aidTypes : [],
    p_building_type: v.buildingType,
    p_publisher_rank: Number(v.publisherRank),
    p_material_provided: v.materialProvided === "oui",
    p_notes: v.notes ?? "",
    p_proposed_to: v.proposedTo || undefined,
  });
  if (error) return { error: friendlyError(error), values };
  revalidatePath("/chantiers");
  redirect(`/chantiers/${id}?publie=1`);
}

export async function claimJobAction(id: string): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_job", { p_job: id });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/chantiers/${id}`);
  revalidatePath("/chantiers");
  return { ok: "Chantier pris !" };
}

async function run(id: string, call: () => PromiseLike<{ error: { message?: string; code?: string } | null }>, ok: string): Promise<SimpleResult> {
  const { error } = await call();
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/chantiers/${id}`);
  revalidatePath("/chantiers");
  return { ok };
}

const field = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function releaseJobAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  const id = field(fd, "id");
  const res = await run(id, () => supabase.rpc("release_job", { p_job: id, p_reason: field(fd, "reason") }), "Chantier rendu.");
  if (res?.ok) redirect("/chantiers/mes");
  return res;
}

export async function cancelJobAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  const id = field(fd, "id");
  return run(id, () => supabase.rpc("cancel_job", { p_job: id, p_reason: field(fd, "reason") }), "Chantier annulé.");
}

export async function reportJobAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const kind = z.enum(["comportement", "autre"]).safeParse(fd.get("kind"));
  if (!kind.success) return { error: "Choisis le motif du signalement." };
  const supabase = await createClient();
  const id = field(fd, "id");
  return run(id, () => supabase.rpc("report_job", { p_job: id, p_kind: kind.data, p_details: field(fd, "details") }),
    "Signalement envoyé. L'admin va l'examiner et décider.");
}

export async function confirmClientInformedAction(id: string): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  return run(id, () => supabase.rpc("confirm_client_informed", { p_job: id }), "C'est noté.");
}

export async function advanceJobAction(id: string, to: "in_progress" | "finished" | "accepted", photos: string[] = []): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  return run(id, () => supabase.rpc("advance_job", { p_job: id, p_to: to, p_photo_paths: photos }), "Étape enregistrée.");
}

// --- Crew availability & profile -------------------------------------------

export async function addAvailabilityAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const viewer = await requireMember();
  const parsed = z
    .object({
      department: z.string().refine(isValidDepartment, "Choisis le département."),
      dateFrom: z.iso.date({ message: "Indique le premier jour libre." }),
      dateTo: z.iso.date({ message: "Indique le dernier jour libre." }),
      note: z.string().trim().max(300).optional(),
    })
    .refine((v) => v.dateTo >= v.dateFrom, { message: "Le dernier jour doit être après le premier." })
    .safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from("crew_availability").insert({
    company_id: viewer.company.id, department: v.department, date_from: v.dateFrom, date_to: v.dateTo, note: v.note || null,
  });
  if (error) return { error: error.code === "23514" ? "Période trop longue (90 jours maximum)." : friendlyError(error) };
  revalidatePath("/chantiers");
  revalidatePath("/publier");
  return { ok: "Disponibilité publiée. Les installateurs la voient dans « Équipes dispo »." };
}

export async function deleteAvailabilityAction(fd: FormData) {
  schedulePush();
  const supabase = await createClient();
  await supabase.from("crew_availability").delete().eq("id", String(fd.get("id")));
  revalidatePath("/publier");
  revalidatePath("/chantiers");
}

export async function saveCrewProfileAction(input: {
  installers: number; vehicles: number; jobTypes: string[]; certifications: string; description: string; photos: string[];
}): Promise<SimpleResult> {
  schedulePush();
  const parsed = z
    .object({
      installers: z.number().int().min(1).max(200),
      vehicles: z.number().int().min(0).max(200),
      jobTypes: z.array(z.enum(["pv", "pac_air_eau", "pac_air_air", "batterie", "autre"])),
      certifications: z.string().max(300),
      description: z.string().max(1000),
      photos: z.array(z.string()).max(12),
    })
    .safeParse(input);
  if (!parsed.success) return { error: "Vérifie les nombres (poseurs, véhicules) et la longueur des textes." };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("upsert_crew_profile", {
    p_installers: v.installers, p_vehicles: v.vehicles, p_job_types: v.jobTypes,
    p_certifications: v.certifications, p_description: v.description, p_photo_paths: v.photos,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/compte/profil-equipe");
  return { ok: "Profil enregistré." };
}
