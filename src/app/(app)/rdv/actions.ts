"use server";

import { schedulePush } from "@/lib/after-push";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, requireMember } from "@/lib/session";
import { encryptContact } from "@/lib/crypto";
import { isValidDepartment } from "@/lib/domain/departments";
import { parisLocalToUtc } from "@/lib/domain/time";

export type PublishState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | null;
export type SimpleResult = { error?: string; ok?: string } | null;

const phoneRe = /^(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}$/;

const publishSchema = z
  .object({
    date: z.iso.date({ message: "Indique la date du RDV." }),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Indique l'heure du RDV."),
    department: z.string().refine(isValidDepartment, "Choisis le département."),
    city: z.string().trim().min(1, "Indique la ville.").max(100),
    postalCode: z.string().trim().regex(/^\d{5}$/, "Code postal à 5 chiffres."),
    product: z.enum(["pv", "pac", "batterie", "autre"], { message: "Choisis le produit." }),
    housing: z.enum(["maison", "appartement", "autre"], { message: "Choisis le type de logement." }),
    isOwner: z.enum(["oui", "non"], { message: "Le client est-il propriétaire ?" }),
    income: z.enum(["tres_modeste", "modeste", "intermediaire", "superieur", "inconnu"]),
    bill: z.string().trim().regex(/^\d{0,5}$/, "Montant en euros, sans virgule.").optional(),
    notes: z.string().trim().max(1000).optional(),
    commission: z.string().trim().max(200).optional(),
    origin: z.enum(["formulaire_web", "recommandation", "salon", "rappel_client", "autre"], {
      message: "L'origine du RDV est obligatoire.",
    }),
    originDetails: z.string().trim().max(200).optional(),
    consentDate: z.iso.date({ message: "Indique la date du consentement." }),
    consentChannel: z.enum(["formulaire_web", "telephone_entrant", "en_personne", "email", "autre"], {
      message: "Indique comment le client a donné son accord.",
    }),
    consentThirdParty: z.literal("oui", { message: "Le client doit avoir accepté d'être recontacté par un autre professionnel." }),
    clientName: z.string().trim().min(2, "Indique le nom du client.").max(120),
    clientPhone: z.string().trim().regex(phoneRe, "Numéro de téléphone français invalide (ex. 06 12 34 56 78)."),
    clientAddress: z.string().trim().min(5, "Indique l'adresse du RDV.").max(250),
    clientEmail: z.union([z.literal(""), z.email("E-mail invalide.")]).optional(),
  })
  .refine((v) => v.origin !== "autre" || (v.originDetails ?? "").length > 0, {
    path: ["originDetails"],
    message: "Précise l'origine du RDV.",
  });

export async function publishAppointmentAction(_prev: PublishState, formData: FormData): Promise<PublishState> {
  schedulePush();
  await requireMember();
  const values = Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const parsed = publishSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { error: "Il manque des informations : corrige les champs en rouge.", fieldErrors, values };
  }
  const v = parsed.data;
  const startsAt = parisLocalToUtc(v.date, v.time);
  const consentAt = parisLocalToUtc(v.consentDate, "00:00");
  const ciphertext = encryptContact({
    name: v.clientName,
    phone: v.clientPhone,
    address: v.clientAddress,
    ...(v.clientEmail ? { email: v.clientEmail } : {}),
  });

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("publish_appointment", {
    p_starts_at: startsAt.toISOString(),
    p_department: v.department,
    p_city: v.city,
    p_postal_code: v.postalCode,
    p_product: v.product,
    p_housing_type: v.housing,
    p_is_owner: v.isOwner === "oui",
    p_income_bracket: v.income,
    p_energy_bill_monthly: v.bill ? Number(v.bill) : (null as unknown as number),
    p_notes: v.notes ?? "",
    p_commission: v.commission ?? "",
    p_origin: v.origin,
    p_origin_details: v.originDetails ?? "",
    p_consent_at: new Date(Math.min(consentAt.getTime(), Date.now())).toISOString(),
    p_consent_channel: v.consentChannel,
    p_consent_third_party: true,
    p_contact_ciphertext: ciphertext,
  });
  if (error) return { error: friendlyError(error), values };
  revalidatePath("/rdv");
  redirect(`/rdv/${id}?publie=1`);
}

export async function claimAppointmentAction(id: string): Promise<SimpleResult> {
  schedulePush();
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_appointment", { p_appointment: id });
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/rdv/${id}`);
  revalidatePath("/rdv");
  return { ok: "RDV pris !" };
}

function idAndText(formData: FormData, field: string) {
  return { id: String(formData.get("id") ?? ""), text: String(formData.get(field) ?? "").trim() };
}

async function run(id: string, call: () => PromiseLike<{ error: { message?: string; code?: string } | null }>, ok: string): Promise<SimpleResult> {
  const { error } = await call();
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/rdv/${id}`);
  revalidatePath("/rdv");
  return { ok };
}

export async function releaseAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const { id, text } = idAndText(fd, "reason");
  const supabase = await createClient();
  const res = await run(id, () => supabase.rpc("release_appointment", { p_appointment: id, p_reason: text }), "RDV rendu.");
  if (res?.ok) redirect("/rdv/mes");
  return res;
}

export async function cancelAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const { id, text } = idAndText(fd, "reason");
  const supabase = await createClient();
  return run(id, () => supabase.rpc("cancel_appointment", { p_appointment: id, p_reason: text }), "RDV annulé.");
}

export async function rescheduleAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const id = String(fd.get("id") ?? "");
  const date = String(fd.get("date") ?? "");
  const time = String(fd.get("time") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { error: "Indique la nouvelle date et l'heure." };
  const supabase = await createClient();
  return run(
    id,
    () => supabase.rpc("reschedule_appointment", { p_appointment: id, p_starts_at: parisLocalToUtc(date, time).toISOString() }),
    "RDV déplacé. L'autre partie est prévenue dans la discussion.",
  );
}

export async function outcomeAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const { id, text } = idAndText(fd, "details");
  const outcome = z.enum(["honore", "signe", "client_absent", "fausses_infos"]).safeParse(fd.get("outcome"));
  if (!outcome.success) return { error: "Choisis comment s'est passé le RDV." };
  if ((outcome.data === "client_absent" || outcome.data === "fausses_infos") && !text) {
    return { error: "Explique en quelques mots ce qui s'est passé : l'admin en a besoin." };
  }
  const supabase = await createClient();
  return run(id, () => supabase.rpc("set_appointment_outcome", { p_appointment: id, p_outcome: outcome.data, p_details: text }), "Merci, c'est noté.");
}

export async function reportAction(_p: SimpleResult, fd: FormData): Promise<SimpleResult> {
  schedulePush();
  const { id, text } = idAndText(fd, "details");
  const kind = z.enum(["rdv_non_honore", "comportement", "fausses_infos", "autre"]).safeParse(fd.get("kind"));
  if (!kind.success) return { error: "Choisis le motif du signalement." };
  const supabase = await createClient();
  return run(id, () => supabase.rpc("report_appointment", { p_appointment: id, p_kind: kind.data, p_details: text }),
    "Signalement envoyé. L'admin va l'examiner et décider.");
}
