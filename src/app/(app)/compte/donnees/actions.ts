"use server";

import { redirect } from "next/navigation";
import { cancelCompanySubscription } from "@/lib/billing/cancel";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { requireViewer } from "@/lib/session";

export type DeleteState = { error?: string } | null;

/** GDPR erasure: hands the company over (or closes it), then deletes the login and personal data. */
export async function deleteAccountAction(_prev: DeleteState, fd: FormData): Promise<DeleteState> {
  const viewer = await requireViewer();
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "SUPPRIMER") {
    return { error: "Tape SUPPRIMER en majuscules pour confirmer." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("prepare_account_deletion");
  if (error) return { error: "La suppression a échoué. Réessaie ou contacte le support." };

  const admin = createAdminClient();
  // If the company was closed (no member left), stop its Stripe subscription so it is not billed again.
  if (viewer.company) {
    const { data: company } = await admin.from("companies").select("status").eq("id", viewer.company.id).maybeSingle();
    if (company?.status === "struck_off") await cancelCompanySubscription(admin, viewer.company.id);
  }

  // Rows owned by the user: profile, membership, notifications, devices (FK cascade); messages and RDV keep no identity.
  const { error: delErr } = await admin.auth.admin.deleteUser(viewer.userId);
  if (delErr) return { error: "La suppression a échoué. Réessaie ou contacte le support." };
  await supabase.auth.signOut();
  redirect("/connexion?compte=supprime");
}
