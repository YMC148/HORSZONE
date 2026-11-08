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
  await seedBulk();
  const count = async (t: "companies" | "appointments" | "jobs") => (await db.from(t).select("id", { count: "exact", head: true })).count;
  console.log(`Companies: ${await count("companies")}, RDV: ${await count("appointments")}, jobs: ${await count("jobs")}`);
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

/** Fictitious SIREN with a valid checksum (prefix 9999…). */
function demoSiren(n: number): string {
  const base = `9999${String(1000 + n).padStart(4, "0")}`;
  for (let c = 0; c < 100; c++) {
    const s = base + String(c).padStart(1, "0").slice(-1);
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      let d = Number(s[8 - i]);
      if (i % 2) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
    }
    if (sum % 10 === 0) return s;
  }
  throw new Error("no siren");
}

const CITIES: Record<string, [string, string][]> = {
  "13": [["Marseille", "13008"], ["Aubagne", "13400"], ["Salon-de-Provence", "13300"]],
  "31": [["Toulouse", "31000"], ["Muret", "31600"], ["Blagnac", "31700"]],
  "33": [["Bordeaux", "33000"], ["Arcachon", "33120"], ["Saint-Médard-en-Jalles", "33160"]],
  "34": [["Montpellier", "34000"], ["Béziers", "34500"], ["Sète", "34200"]],
  "44": [["Nantes", "44000"], ["Saint-Nazaire", "44600"], ["Rezé", "44400"]],
  "59": [["Lille", "59000"], ["Roubaix", "59100"], ["Dunkerque", "59140"]],
  "69": [["Lyon", "69003"], ["Villeurbanne", "69100"], ["Vénissieux", "69200"]],
  "83": [["Toulon", "83000"], ["Fréjus", "83600"], ["Hyères", "83400"]],
};

const BULK: { name: string; type: Seed["type"]; deps: string[] }[] = [
  { name: "Régie Lumière Sud", type: "regie", deps: ["13", "83", "34"] },
  { name: "Contact Énergie Nord", type: "regie", deps: ["59", "44"] },
  { name: "Appel Solaire Conseil", type: "regie", deps: ["31", "33", "34"] },
  { name: "Lucas Bernard EI", type: "commercial", deps: ["69", "13"] },
  { name: "Sophie Lambert Conseil", type: "commercial", deps: ["44", "33"] },
  { name: "Énergie Verte Rhône", type: "installateur", deps: ["69", "13"] },
  { name: "Thermo Confort Ouest", type: "installateur", deps: ["44", "33"] },
  { name: "Soleil du Midi Install", type: "installateur", deps: ["31", "34", "13"] },
  { name: "Nord PAC Services", type: "installateur", deps: ["59"] },
  { name: "Pose Pro Méditerranée", type: "equipe_pose", deps: ["13", "83", "34"] },
  { name: "Équipe Volta Lyon", type: "equipe_pose", deps: ["69"] },
  { name: "Atlantique Pose Solaire", type: "equipe_pose", deps: ["44", "33"] },
  { name: "Toulouse Pose Express", type: "equipe_pose", deps: ["31"] },
  { name: "Flandres Installation", type: "equipe_pose", deps: ["59"] },
];

async function seedBulk() {
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const ids: { id: string; uid: string; type: Seed["type"]; deps: string[] }[] = [];
  for (const [i, c] of BULK.entries()) {
    const email = `demo${i + 1}@horszone.test`;
    const uid = await user(email, `Contact ${c.name}`);
    const siren = demoSiren(i + 1);
    const verified = i !== 4 && i !== 13; // two companies still waiting for verification
    const products = c.type === "equipe_pose" ? (["pv", "batterie"] as const) : (["pv", "pac", "batterie"] as const);
    const { data: company, error } = await db
      .from("companies")
      .upsert({ siren, name: c.name, type: c.type, status: verified ? "verified" : "pending", products: [...products], created_by: uid }, { onConflict: "siren" })
      .select()
      .single();
    if (error) throw error;
    await db.from("company_members").upsert({ company_id: company.id, user_id: uid, role: "owner" });
    await db.from("company_departments").delete().eq("company_id", company.id);
    await db.from("company_departments").insert(c.deps.map((d) => ({ company_id: company.id, department: d })));
    await db.from("documents").delete().eq("company_id", company.id);
    const types = c.type === "installateur" || c.type === "equipe_pose" ? ["kbis", "urssaf", "rc_pro", "decennale", "rge"] : ["kbis", "urssaf", "rc_pro"];
    for (const t of types) {
      const path = `${company.id}/${t}-demo.pdf`;
      await db.storage.from("documents").upload(path, MINI_PDF, { contentType: "application/pdf", upsert: true });
      await db.from("documents").insert({
        company_id: company.id, type: t as never, storage_path: path, file_name: `${t}.pdf`,
        issued_on: t === "kbis" || t === "urssaf" ? day(-15) : null,
        expires_on: t === "kbis" ? day(75) : t === "urssaf" ? day(165) : day(200 + i),
        rge_qualification: t === "rge" ? (i % 2 ? "QualiPAC" : "QualiPV") : null,
        status: verified ? "approved" : "pending", uploaded_by: uid,
      });
    }
    if (c.type === "equipe_pose") {
      await db.from("crew_profiles").upsert({ company_id: company.id, installers_count: 2 + (i % 3), vehicles_count: 1 + (i % 2), job_types: ["pv", "batterie"], description: `${c.name} : pose soignée, chantiers propres.` });
      await db.from("crew_availability").delete().eq("company_id", company.id);
      await db.from("crew_availability").insert({ company_id: company.id, department: c.deps[0], date_from: day(2 + i), date_to: day(6 + i) });
    }
    ids.push({ id: company.id, uid, type: c.type, deps: c.deps });
  }

  // 44 more RDV (50 in total with the 6 above) and 16 more jobs (20 in total).
  const publishers = ids.filter((c) => c.type === "regie" || c.type === "commercial");
  await db.from("appointments").delete().in("company_id", publishers.map((p) => p.id));
  const products = ["pv", "pac", "batterie", "pv", "autre"] as const;
  const origins = ["formulaire_web", "recommandation", "salon", "rappel_client"] as const;
  const names = ["M. Martin", "Mme Bernard", "M. Thomas", "Mme Robert", "M. Richard", "Mme Durand", "M. Dubois", "Mme Laurent"];
  const takers = ids.filter((c) => c.type === "installateur");
  for (let i = 0; i < 44; i++) {
    const pub = publishers[i % publishers.length];
    const dep = pub.deps[i % pub.deps.length];
    const [city, cp] = CITIES[dep][i % 3];
    const startsAt = new Date(Date.now() + ((i % 12) - 2) * 86_400_000);
    startsAt.setUTCHours(8 + (i % 8), 0, 0, 0);
    const past = startsAt.getTime() < Date.now();
    const taker = takers.find((t) => t.deps.includes(dep));
    const claimed = taker && (past || i % 4 === 0);
    const { data: a, error } = await db.from("appointments").insert({
      company_id: pub.id, created_by: pub.uid, starts_at: startsAt.toISOString(), department: dep, city, postal_code: cp,
      product: products[i % products.length], housing_type: i % 7 === 0 ? "appartement" : "maison", is_owner: i % 9 !== 0,
      income_bracket: (["tres_modeste", "modeste", "intermediaire", "superieur", "inconnu"] as const)[i % 5],
      energy_bill_monthly: 90 + (i % 10) * 20, commission: i % 3 === 0 ? null : `${150 + (i % 6) * 50} € si signé`,
      origin: origins[i % origins.length], consent_at: new Date(Math.min(startsAt.getTime() - 5 * 86_400_000, Date.now() - 3_600_000)).toISOString(),
      consent_channel: i % 2 ? "formulaire_web" : "telephone_entrant", consent_third_party: true,
      status: claimed ? (past ? "done" : "claimed") : past ? "expired" : "open",
      claimed_by_company: claimed ? taker!.id : null, claimed_by_user: claimed ? taker!.uid : null,
      claimed_at: claimed ? new Date(startsAt.getTime() - 2 * 86_400_000).toISOString() : null,
      outcome: claimed && past ? ((["honore", "signe", "honore", "client_absent"] as const)[i % 4]) : null,
      outcome_at: claimed && past ? startsAt.toISOString() : null,
    }).select("id").single();
    if (error) throw error;
    await db.from("appointment_contacts").insert({
      appointment_id: a.id,
      ciphertext: encryptContact({ name: names[i % names.length], phone: `06 ${String(10 + i).padStart(2, "0")} 20 30 40`, address: `${i + 3} avenue de la République, ${cp} ${city}` }),
      purge_after: new Date(startsAt.getTime() + 90 * 86_400_000).toISOString().slice(0, 10),
    });
    if (claimed) await db.from("appointment_claims").insert({ appointment_id: a.id, company_id: taker!.id, user_id: taker!.uid, claimed_at: new Date(startsAt.getTime() - 2 * 86_400_000).toISOString() });
  }

  const installers = ids.filter((c) => c.type === "installateur");
  await db.from("jobs").delete().in("company_id", installers.map((p) => p.id));
  const jobTypes = ["pv", "pac_air_eau", "batterie", "pv", "pac_air_air"] as const;
  for (let i = 0; i < 16; i++) {
    const inst = installers[i % installers.length];
    const dep = inst.deps[i % inst.deps.length];
    const [city, cp] = CITIES[dep][(i + 1) % 3];
    const jt = jobTypes[i % jobTypes.length];
    const { error } = await db.from("jobs").insert({
      company_id: inst.id, created_by: inst.uid, job_type: jt,
      power_or_model: jt === "pv" ? `${3 + (i % 7)} kWc` : jt === "batterie" ? "Batterie 10 kWh" : "PAC 8 kW",
      department: dep, city, postal_code: cp, date_from: day(3 + i), date_to: day(10 + i), duration_days: 1 + (i % 3),
      price_eur: 600 + i * 150, is_aided: i % 3 === 0, aid_types: i % 3 === 0 ? ["cee"] : [], building_type: "maison_individuelle",
      publisher_rank: i % 4 === 0 ? 1 : 0, material_provided: i % 2 === 0,
    });
    if (error) throw error;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
