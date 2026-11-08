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
  { email: "installateur2@horszone.test", person: "Claire Morel", siren: "999990054", name: "Solaire Atlantique", type: "installateur", status: "verified", products: ["pv", "pac", "batterie"], departments: ["33", "24", "17"], docs: "all-approved" },
  { email: "pose2@horszone.test", person: "Yanis Roux", siren: "999990062", name: "Pose Express Atlantique", type: "equipe_pose", status: "verified", products: ["pv", "batterie"], departments: ["33", "40", "64"], docs: "all-approved" },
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
  await seedJobs();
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

async function seedJobs() {
  const inst = await companyId("999990054");
  const crew = await companyId("999990062");
  const { data: users } = await db.auth.admin.listUsers();
  const by = users.users.find((u) => u.email === "installateur2@horszone.test")!.id;
  await db.from("jobs").delete().eq("company_id", inst);
  await db.from("crew_availability").delete().eq("company_id", crew);
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const jobs = [
    { job_type: "pv", power_or_model: "9 kWc, 20 panneaux, micro-onduleurs", city: "Pessac", postal_code: "33600", department: "33", date_from: day(5), date_to: day(12), duration_days: 2, price_eur: 1900, is_aided: true, aid_types: ["cee"], publisher_rank: 0, material_provided: true },
    { job_type: "pac_air_eau", power_or_model: "PAC 11 kW monobloc", city: "Mérignac", postal_code: "33700", department: "33", date_from: day(8), date_to: day(20), duration_days: 3, price_eur: 2800, is_aided: true, aid_types: ["maprimerenov", "cee"], publisher_rank: 0, material_provided: true },
    { job_type: "batterie", power_or_model: "Batterie 10 kWh", city: "Libourne", postal_code: "33500", department: "33", date_from: day(3), date_to: day(6), duration_days: 1, price_eur: 650, is_aided: false, aid_types: [], publisher_rank: 1, material_provided: true },
    { job_type: "pv", power_or_model: "6 kWc, 14 panneaux", city: "Périgueux", postal_code: "24000", department: "24", date_from: day(10), date_to: day(25), duration_days: 1.5, price_eur: 1400, is_aided: false, aid_types: [], publisher_rank: 0, material_provided: false },
  ] as const;
  for (const j of jobs) {
    const { error } = await db.from("jobs").insert({ ...j, aid_types: [...j.aid_types], company_id: inst, created_by: by, building_type: "maison_individuelle", notes: null });
    if (error) throw error;
  }
  await db.from("crew_profiles").upsert({
    company_id: crew, installers_count: 3, vehicles_count: 2, job_types: ["pv", "batterie"],
    certifications: "QualiPV, habilitation électrique BR", description: "Équipe de 3 poseurs expérimentés, 400 chantiers PV réalisés en Gironde et dans les Landes.",
  });
  await db.from("crew_availability").insert([
    { company_id: crew, department: "33", date_from: day(4), date_to: day(9), note: "3 poseurs, PV et batterie" },
    { company_id: crew, department: "40", date_from: day(14), date_to: day(18), note: null },
  ]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
