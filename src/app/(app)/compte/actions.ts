"use server";

import { schedulePush } from "@/lib/after-push";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, requireMember } from "@/lib/session";
import { isValidDepartment } from "@/lib/domain/departments";
import { computeExpiry, DOCUMENT_RULES } from "@/lib/domain/documents";

export type ActionResult = { ok?: boolean; error?: string } | null;

export async function signOutAction() {
  schedulePush();
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}

export async function updateDepartmentsAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  schedulePush();
  const deps = formData.getAll("departments").map(String).filter(isValidDepartment);
  if (deps.length === 0) return { error: "Choisis au moins un département." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_company_departments", { p_departments: deps });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function inviteMemberAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  schedulePush();
  const viewer = await requireMember();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!z.email().safeParse(email).success) return { error: "Cette adresse e-mail n'a pas l'air correcte." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_invitations")
    .insert({ company_id: viewer.company.id, email, invited_by: viewer.userId });
  if (error) {
    return { error: error.code === "23505" ? "Cette personne est déjà invitée." : friendlyError(error) };
  }
  revalidatePath("/compte");
  return { ok: true };
}

export async function revokeInvitationAction(formData: FormData) {
  schedulePush();
  const supabase = await createClient();
  await supabase.from("company_invitations").delete().eq("id", String(formData.get("id")));
  revalidatePath("/compte");
}

export async function removeMemberAction(formData: FormData) {
  schedulePush();
  const supabase = await createClient();
  await supabase.rpc("remove_member", { p_user: String(formData.get("userId")) });
  revalidatePath("/compte");
}

const documentSchema = z.object({
  type: z.enum(["kbis", "urssaf", "rc_pro", "decennale", "rge"]),
  storagePath: z.string().min(10),
  fileName: z.string().max(200),
  date: z.iso.date(),
  rgeQualification: z.string().max(60).optional(),
});

/** Records a justificatif after the browser uploaded the file to the private bucket. */
export async function recordDocumentAction(input: z.input<typeof documentSchema>): Promise<ActionResult> {
  schedulePush();
  const viewer = await requireMember();
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { error: "Il manque une information sur le document. Vérifie la date." };
  const v = parsed.data;

  const rule = DOCUMENT_RULES[v.type];
  const expiresOn = computeExpiry(v.type, v.date);
  const today = new Date().toISOString().slice(0, 10);
  if (expiresOn < today) {
    return {
      error:
        rule.dateMode === "issued"
          ? `Ce document est trop ancien : il faut un ${rule.label} de moins de ${rule.validityMonths} mois.`
          : "Ce document est déjà expiré. Envoie l'attestation en cours de validité.",
    };
  }
  if (rule.dateMode === "issued" && v.date > today) return { error: "La date de délivrance ne peut pas être dans le futur." };
  if (v.type === "rge" && !v.rgeQualification) return { error: "Indique ta qualification RGE (QualiPV, QualiPAC…)." };

  const supabase = await createClient();
  const { error } = await supabase.from("documents").insert({
    company_id: viewer.company.id,
    type: v.type,
    storage_path: v.storagePath,
    file_name: v.fileName,
    issued_on: rule.dateMode === "issued" ? v.date : null,
    expires_on: expiresOn,
    rge_qualification: v.type === "rge" ? v.rgeQualification : null,
    uploaded_by: viewer.userId,
  });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/", "layout");
  return { ok: true };
}
