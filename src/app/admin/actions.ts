"use server";

import { schedulePush } from "@/lib/after-push";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { cancelCompanySubscription } from "@/lib/billing/cancel";
import { friendlyError, requireAdmin } from "@/lib/session";

function back(path: string, message: string, kind: "ok" | "erreur" = "ok"): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

export async function setCompanyStatusAction(formData: FormData) {
  schedulePush();
  await requireAdmin();
  const id = String(formData.get("companyId"));
  const status = z.enum(["pending", "verified", "rejected", "suspended", "struck_off"]).parse(formData.get("status"));
  const reason = String(formData.get("reason") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_company_status", { p_company: id, p_status: status, p_reason: reason });
  const path = `/admin/entreprises/${id}`;
  if (error) back(path, friendlyError(error), "erreur");
  // A struck-off company must not keep paying for access it lost.
  if (status === "struck_off") await cancelCompanySubscription(createAdminClient(), id);
  revalidatePath("/admin", "layout");
  back(path, "Statut mis à jour.");
}

export async function reviewDocumentAction(formData: FormData) {
  schedulePush();
  await requireAdmin();
  const companyId = String(formData.get("companyId"));
  const approve = formData.get("decision") === "approve";
  const reason = String(formData.get("reason") ?? "");
  const expires = String(formData.get("expiresOn") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_document", {
    p_document: String(formData.get("documentId")),
    p_approve: approve,
    p_reason: reason,
    p_expires_on: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : undefined,
  });
  const path = `/admin/entreprises/${companyId}`;
  if (error) back(path, friendlyError(error), "erreur");
  revalidatePath("/admin", "layout");
  back(path, approve ? "Document validé." : "Document refusé.");
}

export async function updateSettingsAction(formData: FormData) {
  schedulePush();
  await requireAdmin();
  const supabase = await createClient();
  const free = formData.get("launch_free_mode") === "on";
  const euros = Number(String(formData.get("subscription_price") ?? "").replace(",", "."));
  const terms = String(formData.get("terms_version") ?? "").trim();
  const trial = Number(formData.get("subscription_trial_days") ?? 0);
  const grace = Number(formData.get("subscription_grace_days") ?? 0);
  if (!Number.isInteger(trial) || trial < 0 || trial > 90) back("/admin/reglages", "Durée d'essai invalide (0 à 90 jours).", "erreur");
  if (!Number.isInteger(grace) || grace < 0 || grace > 30) back("/admin/reglages", "Délai de grâce invalide (0 à 30 jours).", "erreur");
  if (!Number.isFinite(euros) || euros < 0 || euros > 10000) back("/admin/reglages", "Prix invalide.", "erreur");
  if (!terms) back("/admin/reglages", "La version des CGU ne peut pas être vide.", "erreur");

  const { data: current } = await supabase.from("app_settings").select("key, value");
  const get = (k: string) => current?.find((s) => s.key === k)?.value;
  const updates: [string, unknown][] = [
    ["launch_free_mode", free],
    ["subscription_price_cents", Math.round(euros * 100)],
    ["terms_version", terms],
    ["subscription_trial_days", trial],
    ["subscription_grace_days", grace],
  ];
  for (const [key, value] of updates) {
    if (JSON.stringify(get(key)) === JSON.stringify(value)) continue;
    const { error } = await supabase.rpc("admin_set_setting", { p_key: key, p_value: value as never });
    if (error) back("/admin/reglages", friendlyError(error), "erreur");
  }
  revalidatePath("/", "layout");
  back("/admin/reglages", "Réglages enregistrés.");
}

export async function resolveReportAction(formData: FormData) {
  schedulePush();
  await requireAdmin();
  const decision = z.enum(["sanctioned", "dismissed"]).parse(formData.get("decision"));
  const sanction = z.enum(["none", "suspended", "struck_off"]).catch("none").parse(formData.get("sanction"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_report", {
    p_report: String(formData.get("reportId")),
    p_decision: decision,
    p_note: String(formData.get("note") ?? ""),
    p_sanction: decision === "sanctioned" && sanction !== "none" ? sanction : undefined,
  });
  if (error) back("/admin/signalements", friendlyError(error), "erreur");
  if (decision === "sanctioned" && sanction === "struck_off") {
    const admin = createAdminClient();
    const { data: report } = await admin.from("reports").select("against_company").eq("id", String(formData.get("reportId"))).maybeSingle();
    if (report) await cancelCompanySubscription(admin, report.against_company);
  }
  revalidatePath("/admin", "layout");
  back("/admin/signalements", decision === "sanctioned" ? "Sanction appliquée." : "Signalement classé sans suite.");
}
