"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/session";
import { isValidSiren, normalizeSiren } from "@/lib/domain/siren";
import { isValidDepartment } from "@/lib/domain/departments";
import { lookupSiren, type SirenInfo } from "@/lib/verification/siren-lookup";

export type FormValues = {
  siren?: string; name?: string; type?: string; products?: string[]; departments?: string[];
  phone?: string; fullName?: string;
};
export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: FormValues } | null;

const schema = z.object({
  siren: z.string().refine((s) => isValidSiren(s), "Ce SIREN n'est pas valide : vérifie les 9 chiffres (sur ton Kbis)."),
  name: z.string().trim().min(2, "Indique la raison sociale.").max(160),
  type: z.enum(["regie", "commercial", "installateur", "equipe_pose"], { message: "Choisis ton activité." }),
  products: z.array(z.enum(["pv", "pac", "batterie", "autre"])).min(1, "Choisis au moins un produit."),
  departments: z
    .array(z.string().refine(isValidDepartment))
    .min(1, "Choisis au moins un département.")
    .max(101),
  phone: z.string().trim().max(30).optional(),
  fullName: z.string().trim().min(2, "Indique ton nom.").max(120),
  terms: z.string().min(1, "Tu dois accepter les CGU pour continuer."),
  termsVersion: z.string(),
});

export async function createCompanyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Echoed back so the form keeps what the user typed when there is an error.
  const values: FormValues = {
    siren: String(formData.get("siren") ?? ""),
    name: String(formData.get("name") ?? ""),
    type: String(formData.get("type") ?? ""),
    products: formData.getAll("products").map(String),
    departments: formData.getAll("departments").map(String),
    phone: String(formData.get("phone") ?? ""),
    fullName: String(formData.get("fullName") ?? ""),
  };
  const parsed = schema.safeParse({
    siren: String(formData.get("siren") ?? ""),
    name: formData.get("name"),
    type: formData.get("type"),
    products: formData.getAll("products"),
    departments: formData.getAll("departments"),
    phone: formData.get("phone") ?? "",
    fullName: formData.get("fullName"),
    terms: formData.get("terms") ?? "",
    termsVersion: formData.get("termsVersion") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Corrige les champs en rouge.", fieldErrors, values };
  }
  const v = parsed.data;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/connexion");

  await supabase.from("profiles").update({ full_name: v.fullName, phone: v.phone || null }).eq("id", auth.user.id);

  const { error } = await supabase.rpc("create_company", {
    p_siren: normalizeSiren(v.siren)!,
    p_name: v.name,
    p_type: v.type,
    p_products: v.products,
    p_departments: v.departments,
    p_phone: v.phone ?? "",
    p_terms_version: v.termsVersion,
  });
  if (error) return { error: friendlyError(error), values };
  redirect("/compte?bienvenue=1");
}

export async function acceptInvitationAction(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", {
    p_invitation: String(formData.get("invitation")),
    p_terms_version: String(formData.get("termsVersion")),
  });
  if (error) redirect(`/inscription?erreur=${encodeURIComponent(friendlyError(error))}`);
  redirect("/rdv");
}

/** Looks the SIREN up in the public company directory to pre-fill the name and warn early. */
export async function lookupSirenAction(raw: string): Promise<SirenInfo | null> {
  const siren = normalizeSiren(raw);
  if (!siren || !isValidSiren(siren)) return null;
  return lookupSiren(siren);
}
