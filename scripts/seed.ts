/**
 * Local demo data. Run after `npx supabase db reset`:  npm run seed
 * Never run against production.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import { encryptContact } from "../src/lib/contact-cipher";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!url?.includes("127.0.0.1") && !url?.includes("localhost")) {
  throw new Error("Seed refused: NEXT_PUBLIC_SUPABASE_URL is not a local instance.");
}
const db = createClient<Database>(url, key, { auth: { persistSession: false } });

const MINI_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj " +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 120]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj " +
    "4 0 obj<</Length 52>>stream\nBT /F1 18 Tf 20 60 Td (Document de demonstration) Tj ET\nendstream endobj " +
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);

function isoInDays(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function user(email: string, fullName: string, isAdmin = false) {
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  let id = data.user?.id;
  if (error) {
    const { data: list } = await db.auth.admin.listUsers();
    id = list.users.find((u) => u.email === email)?.id;
  }
  if (!id) throw error ?? new Error(`cannot create ${email}`);
  await db.from("profiles").update({ full_name: fullName, is_admin: isAdmin }).eq("id", id);
  return id;
}

type Seed = {
  email: string;
  person: string;
  siren: string;
  name: string;
  type: Database["public"]["Enums"]["company_type"];
  status: Database["public"]["Enums"]["company_status"];
  products: Database["public"]["Enums"]["product"][];
  departments: string[];
  docs: "all-approved" | "pending" | "none";
};

// Fictitious SIRENs (valid checksum, 99999… prefix) — never real companies.
const COMPANIES: Seed[] = [
  { email: "regie@horszone.test", person: "Sarah Martin", siren: "999990013", name: "Régie Soleil Conseil", type: "regie", status: "verified", products: ["pv", "pac"], departments: ["33", "40", "47"], docs: "all-approved" },
  { email: "commercial@horszone.test", person: "Karim Benali", siren: "999990021", name: "KB Énergie", type: "commercial", status: "verified", products: ["pv", "batterie"], departments: ["13", "84", "83"], docs: "all-approved" },
  { email: "installateur@horszone.test", person: "Julien Roche", siren: "999990039", name: "Roche Solaire Installation", type: "installateur", status: "pending", products: ["pv", "pac", "batterie"], departments: ["69", "01", "38"], docs: "pending" },
  { email: "pose@horszone.test", person: "Mehdi Haddad", siren: "999990047", name: "Équipe Pose Sud-Ouest", type: "equipe_pose", status: "pending", products: ["pv"], departments: ["31", "32", "82"], docs: "none" },
];

async function main() {
  await user("admin@horszone.test", "Admin Hors Zone", true);
  for (const c of COMPANIES) {
    const uid = await user(c.email, c.person);
    const { data: company, error } = await db
      .from("companies")
      .upsert({ siren: c.siren, name: c.name, type: c.type, status: c.status, products: c.products, created_by: uid, verified_at: c.status === "verified" ? new Date().toISOString() : null }, { onConflict: "siren" })
      .select()
      .single();
    if (error) throw error;
    await db.from("company_members").upsert({ company_id: company.id, user_id: uid, role: "owner" });
    await db.from("company_departments").upsert(c.departments.map((d) => ({ company_id: company.id, department: d })));
    await db.from("terms_acceptances").upsert({ user_id: uid, terms_version: "2026-11-provisoire" }, { onConflict: "user_id,terms_version" });

    if (c.docs === "none") continue;
    const types: Database["public"]["Enums"]["document_type"][] =
      c.type === "installateur" || c.type === "equipe_pose" ? ["kbis", "urssaf", "rc_pro", "decennale", "rge"] : ["kbis", "urssaf", "rc_pro"];
    await db.from("documents").delete().eq("company_id", company.id);
    for (const t of types) {
      const path = `${company.id}/${t}-demo.pdf`;
      await db.storage.from("documents").upload(path, MINI_PDF, { contentType: "application/pdf", upsert: true });
      await db.from("documents").insert({
        company_id: company.id,
        type: t,
        storage_path: path,
        file_name: `${t}-demo.pdf`,
        issued_on: t === "kbis" || t === "urssaf" ? isoInDays(-10) : null,
        expires_on: t === "rc_pro" ? isoInDays(20) : isoInDays(t === "kbis" ? 80 : 170),
        rge_qualification: t === "rge" ? "QualiPV" : null,
        status: c.docs === "all-approved" ? "approved" : "pending",
        uploaded_by: uid,
      });
    }
  }
  await seedAppointments();
  console.log("Demo data ready. Log in with e.g. admin@horszone.test (code in Mailpit: http://127.0.0.1:54324).");
}

async function companyId(siren: string) {
  const { data } = await db.from("companies").select("id").eq("siren", siren).single();
  return data!.id;
}

async function seedAppointments() {
  const regie = await companyId("999990013");
  const commercial = await companyId("999990021");
  const { data: users } = await db.auth.admin.listUsers();
  const uid = (email: string) => users.users.find((u) => u.email === email)!.id;
  await db.from("appointments").delete().in("company_id", [regie, commercial]);

  const at = (days: number, hour: number) => {
    const d = new Date(Date.now() + days * 86_400_000);
    d.setUTCHours(hour - 1, 0, 0, 0); // ~Paris time in winter
    return d.toISOString();
  };
  const rows = [
    { company_id: regie, by: "regie@horszone.test", starts_at: at(1, 10), department: "33", city: "Mérignac", postal_code: "33700", product: "pv", commission: "300 € si signé" },
    { company_id: regie, by: "regie@horszone.test", starts_at: at(1, 15), department: "40", city: "Mont-de-Marsan", postal_code: "40000", product: "pac", commission: "250 €" },
    { company_id: regie, by: "regie@horszone.test", starts_at: at(2, 9), department: "47", city: "Agen", postal_code: "47000", product: "batterie", commission: null },
    { company_id: regie, by: "regie@horszone.test", starts_at: at(3, 14), department: "69", city: "Villeurbanne", postal_code: "69100", product: "pv", commission: "400 € si signé" },
    { company_id: commercial, by: "commercial@horszone.test", starts_at: at(2, 11), department: "13", city: "Aix-en-Provence", postal_code: "13100", product: "pv", commission: "10 % du HT" },
    { company_id: commercial, by: "commercial@horszone.test", starts_at: at(4, 17), department: "38", city: "Grenoble", postal_code: "38000", product: "pac", commission: "200 €" },
  ] as const;
  const names = ["M. Durand", "Mme Petit", "M. Leroy", "Mme Moreau", "M. Garcia", "Mme Fournier"];
  for (const [i, r] of rows.entries()) {
    const { data: a, error } = await db.from("appointments").insert({
      company_id: r.company_id, created_by: uid(r.by), starts_at: r.starts_at, department: r.department, city: r.city,
      postal_code: r.postal_code, product: r.product, housing_type: "maison", is_owner: true,
      income_bracket: i % 2 ? "intermediaire" : "modeste", energy_bill_monthly: 120 + i * 30,
      notes: i === 0 ? "Toiture plein sud, 2 pans. Client disponible le matin." : null, commission: r.commission,
      origin: i % 3 === 0 ? "formulaire_web" : i % 3 === 1 ? "salon" : "recommandation",
      consent_at: new Date(Date.now() - 2 * 86_400_000).toISOString(), consent_channel: "formulaire_web", consent_third_party: true,
    }).select("id").single();
    if (error) throw error;
    await db.from("appointment_contacts").insert({
      appointment_id: a.id,
      ciphertext: encryptContact({ name: names[i], phone: `06 12 34 56 ${String(10 + i)}`, address: `${10 + i} rue de la Paix, ${r.postal_code} ${r.city}` }),
      purge_after: new Date(Date.parse(r.starts_at) + 90 * 86_400_000).toISOString().slice(0, 10),
    });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
