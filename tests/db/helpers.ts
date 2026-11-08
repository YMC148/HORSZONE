import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { readFileSync } from "node:fs";

// Load .env.local for DB tests (local Supabase only).
for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!URL.includes("127.0.0.1")) throw new Error("DB tests only run against local Supabase");

export const service = createClient<Database>(URL, SERVICE, { auth: { persistSession: false } });

/** Creates a confirmed user with a password and returns a client logged in as them. */
export async function newUser(tag: string): Promise<{ id: string; email: string; client: SupabaseClient<Database> }> {
  const email = `${tag}-${crypto.randomUUID().slice(0, 8)}@test.horszone`;
  const password = crypto.randomUUID();
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient<Database>(URL, ANON, { auth: { persistSession: false } });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  return { id: data.user!.id, email, client };
}

let sirenCounter = Math.floor(Math.random() * 90000);
/** Fictitious SIREN with a valid checksum. */
export function fakeSiren(): string {
  for (;;) {
    const base = `9${String(10000000 + ((sirenCounter++ * 7919) % 89999999)).slice(0, 7)}`;
    for (let c = 0; c < 10; c++) {
      const s = base + c;
      let sum = 0;
      for (let i = 0; i < 9; i++) {
        let d = Number(s[8 - i]);
        if (i % 2) { d *= 2; if (d > 9) d -= 9; }
        sum += d;
      }
      if (sum % 10 === 0) return s;
    }
  }
}

export const TERMS = "2026-11-provisoire";

export async function newCompanyOwner(tag: string, type: Database["public"]["Enums"]["company_type"] = "regie") {
  const u = await newUser(tag);
  const { data: companyId, error } = await u.client.rpc("create_company", {
    p_siren: fakeSiren(),
    p_name: `Test ${tag}`,
    p_type: type,
    p_products: ["pv"],
    p_departments: ["33"],
    p_phone: "",
    p_terms_version: TERMS,
  });
  if (error) throw error;
  return { ...u, companyId: companyId as string };
}

/** Company owner whose company is verified with all documents approved (set up with the service role). */
export async function newVerifiedOwner(tag: string, type: Database["public"]["Enums"]["company_type"] = "regie") {
  const o = await newCompanyOwner(tag, type);
  await service.from("companies").update({ status: "verified" }).eq("id", o.companyId);
  const types: Database["public"]["Enums"]["document_type"][] =
    type === "installateur" || type === "equipe_pose" ? ["kbis", "urssaf", "rc_pro", "decennale", "rge"] : ["kbis", "urssaf", "rc_pro"];
  await service.from("documents").insert(
    types.map((t) => ({
      company_id: o.companyId, type: t, storage_path: `${o.companyId}/${t}.pdf`, expires_on: "2099-01-01", status: "approved" as const,
    })),
  );
  return o;
}

export function inHours(h: number) {
  return new Date(Date.now() + h * 3_600_000).toISOString();
}

type Client = Awaited<ReturnType<typeof newUser>>["client"];

export async function publish(client: Client, overrides: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc("publish_appointment", {
    p_starts_at: inHours(48),
    p_department: "33",
    p_city: "Bordeaux",
    p_postal_code: "33000",
    p_product: "pv",
    p_housing_type: "maison",
    p_is_owner: true,
    p_income_bracket: "modeste",
    p_energy_bill_monthly: 180,
    p_notes: "Toiture sud",
    p_commission: "300 € si signé",
    p_origin: "formulaire_web",
    p_origin_details: "",
    p_consent_at: new Date(Date.now() - 3_600_000).toISOString(),
    p_consent_channel: "formulaire_web",
    p_consent_third_party: true,
    p_contact_ciphertext: "v1:aXY=:dGFn:Y3Q=",
    ...overrides,
  } as never);
  return { id: data as unknown as string, error };
}

export function inDays(d: number) {
  return new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
}

export async function publishJob(client: Client, overrides: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc("publish_job", {
    p_job_type: "pv",
    p_power_or_model: "9 kWc, 20 panneaux",
    p_department: "33",
    p_city: "Pessac",
    p_postal_code: "33600",
    p_date_from: inDays(7),
    p_date_to: inDays(10),
    p_duration_days: 2,
    p_price_eur: 1800,
    p_is_aided: false,
    p_aid_types: [],
    p_building_type: "maison_individuelle",
    p_publisher_rank: 0,
    p_material_provided: true,
    p_notes: "",
    p_proposed_to: null,
    ...overrides,
  } as never);
  return { id: data as unknown as string, error };
}

/** Sets the qualification on the company's approved RGE document. */
export async function setRge(companyId: string, qualification: string | null, expires = "2099-01-01") {
  await service.from("documents").update({ rge_qualification: qualification, expires_on: expires }).eq("company_id", companyId).eq("type", "rge");
}
