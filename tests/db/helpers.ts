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
