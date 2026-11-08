import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];
export type Company = Tables["companies"]["Row"];
export type Profile = Tables["profiles"]["Row"];

export type Viewer = {
  userId: string;
  email: string;
  profile: Profile | null;
  company: Company | null;
  role: Database["public"]["Enums"]["member_role"] | null;
  departments: string[];
  /** Required documents without an approved, valid version. */
  missingDocuments: Database["public"]["Enums"]["document_type"][];
  /** Subset of missingDocuments that the company still has to send (nothing pending review). */
  documentsToSend: Database["public"]["Enums"]["document_type"][];
  canClaim: boolean;
  /** Free launch mode is on, or the company has an active subscription. */
  hasAccess: boolean;
};

/** Loads the logged-in user with their company. Memoised per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", auth.user.id).maybeSingle(),
    supabase.from("company_members").select("role, companies(*)").eq("user_id", auth.user.id).maybeSingle(),
  ]);

  const company = (membership?.companies as Company | null) ?? null;
  let departments: string[] = [];
  let missingDocuments: Viewer["missingDocuments"] = [];
  let documentsToSend: Viewer["documentsToSend"] = [];
  let canClaim = false;
  let hasAccess = false;

  if (company) {
    const today = new Date().toISOString().slice(0, 10);
    const [deps, missing, claim, pending, access] = await Promise.all([
      supabase.from("company_departments").select("department").eq("company_id", company.id),
      supabase.rpc("missing_documents", { target: company.id }),
      supabase.rpc("company_can_claim", { target: company.id }),
      supabase.from("documents").select("type").eq("company_id", company.id).eq("status", "pending").gte("expires_on", today),
      supabase.rpc("company_has_access", { target: company.id }),
    ]);
    hasAccess = access.data === true;
    departments = (deps.data ?? []).map((d) => d.department).sort();
    missingDocuments = missing.data ?? [];
    const pendingTypes = new Set((pending.data ?? []).map((d) => d.type));
    documentsToSend = missingDocuments.filter((t) => !pendingTypes.has(t));
    canClaim = claim.data === true;
  }

  return {
    userId: auth.user.id,
    email: auth.user.email ?? "",
    profile,
    company,
    role: membership?.role ?? null,
    departments,
    missingDocuments,
    documentsToSend,
    canClaim,
    hasAccess,
  };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/connexion");
  return viewer;
}

/** Logged-in user who belongs to a company. */
export async function requireMember(): Promise<Viewer & { company: Company }> {
  const viewer = await requireViewer();
  if (!viewer.company) redirect("/inscription");
  return viewer as Viewer & { company: Company };
}

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!viewer.profile?.is_admin) redirect("/rdv");
  return viewer;
}

/** Turns a Postgres/Supabase error into a sentence a user can act on. */
export function friendlyError(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return "Une erreur est survenue. Réessaie dans un instant.";
  if (error.code === "P0001" || error.code === "42501") return error.message ?? "Action impossible.";
  if (error.code === "23505") return "Cette information existe déjà.";
  return "Une erreur est survenue. Réessaie dans un instant ; si ça continue, contacte le support.";
}
