import { describe, expect, it, beforeAll } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { newCompanyOwner, newUser, service, TERMS, URL, fakeSiren } from "./helpers";

const PDF = new Blob(["%PDF-1.4 test"], { type: "application/pdf" });

async function makeAdmin() {
  const admin = await newUser("admin");
  await service.from("profiles").update({ is_admin: true }).eq("id", admin.id);
  return admin;
}

async function uploadDoc(
  owner: Awaited<ReturnType<typeof newCompanyOwner>>,
  type: "kbis" | "urssaf" | "rc_pro" | "decennale" | "rge",
  expires = "2099-01-01",
) {
  const path = `${owner.companyId}/${type}-${crypto.randomUUID()}.pdf`;
  const up = await owner.client.storage.from("documents").upload(path, PDF);
  expect(up.error).toBeNull();
  const { data, error } = await owner.client
    .from("documents")
    .insert({ company_id: owner.companyId, type, storage_path: path, expires_on: expires, uploaded_by: owner.id })
    .select("id, status")
    .single();
  expect(error).toBeNull();
  return { id: data!.id, path, status: data!.status };
}

describe("company sign-up", () => {
  it("creates a pending company owned by the caller, with CGU acceptance recorded", async () => {
    const a = await newCompanyOwner("signup");
    const { data: company } = await a.client.from("companies").select("status").eq("id", a.companyId).single();
    expect(company?.status).toBe("pending");
    const { data: m } = await a.client.from("company_members").select("role").eq("user_id", a.id).single();
    expect(m?.role).toBe("owner");
    const { data: t } = await a.client.from("terms_acceptances").select("terms_version, accepted_at").eq("user_id", a.id);
    expect(t?.[0]?.terms_version).toBe(TERMS);
  });

  it("refuses a second company for the same user", async () => {
    const a = await newCompanyOwner("double");
    const { error } = await a.client.rpc("create_company", {
      p_siren: fakeSiren(), p_name: "Autre", p_type: "regie", p_products: ["pv"], p_departments: ["33"], p_phone: "", p_terms_version: TERMS,
    });
    expect(error?.message).toMatch(/déjà rattaché/);
  });

  it("refuses sign-up without the current CGU version", async () => {
    const u = await newUser("noterms");
    const { error } = await u.client.rpc("create_company", {
      p_siren: fakeSiren(), p_name: "X", p_type: "regie", p_products: ["pv"], p_departments: ["33"], p_phone: "", p_terms_version: "old",
    });
    expect(error?.message).toMatch(/CGU/);
  });
});

describe("row level security", () => {
  let a: Awaited<ReturnType<typeof newCompanyOwner>>;
  let b: Awaited<ReturnType<typeof newCompanyOwner>>;
  let docA: Awaited<ReturnType<typeof uploadDoc>>;

  beforeAll(async () => {
    a = await newCompanyOwner("rls-a");
    b = await newCompanyOwner("rls-b");
    docA = await uploadDoc(a, "kbis");
  });

  it("anonymous visitors see nothing", async () => {
    const anon = createClient(URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data } = await anon.from("companies").select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("a company cannot read another company's documents or files", async () => {
    const { data } = await b.client.from("documents").select("id").eq("id", docA.id);
    expect(data).toHaveLength(0);
    const { data: file } = await b.client.storage.from("documents").download(docA.path);
    expect(file).toBeNull();
  });

  it("a company cannot upload into another company's folder", async () => {
    const { error } = await b.client.storage.from("documents").upload(`${a.companyId}/evil.pdf`, PDF);
    expect(error).not.toBeNull();
    const { error: e2 } = await b.client
      .from("documents")
      .insert({ company_id: a.companyId, type: "kbis", storage_path: `${a.companyId}/x.pdf`, expires_on: "2099-01-01", uploaded_by: b.id });
    expect(e2).not.toBeNull();
  });

  it("a new document is always pending; users cannot approve their own documents", async () => {
    expect(docA.status).toBe("pending");
    const { error } = await a.client.from("documents").update({ status: "approved" }).eq("id", docA.id);
    expect(error).not.toBeNull();
    const { error: e2 } = await a.client.from("documents").insert({
      company_id: a.companyId, type: "urssaf", storage_path: `${a.companyId}/u.pdf`, expires_on: "2099-01-01", uploaded_by: a.id,
      status: "approved",
    });
    expect(e2).not.toBeNull();
  });

  it("users cannot verify their own company nor make themselves admin", async () => {
    const { error } = await a.client.from("companies").update({ status: "verified" }).eq("id", a.companyId);
    expect(error).not.toBeNull();
    const { error: e2 } = await a.client.from("profiles").update({ is_admin: true }).eq("id", a.id);
    expect(e2).not.toBeNull();
    const { error: e3 } = await a.client.rpc("admin_set_company_status", { p_company: a.companyId, p_status: "verified", p_reason: "" });
    expect(e3?.code).toBe("42501");
  });

  it("owners can rename their company but not someone else's", async () => {
    const { error } = await a.client.from("companies").update({ name: "Nouveau nom A" }).eq("id", a.companyId);
    expect(error).toBeNull();
    const { data } = await b.client.from("companies").update({ name: "Piraté" }).eq("id", a.companyId).select("id");
    expect(data).toHaveLength(0);
  });

  it("the audit log is hidden from non-admins", async () => {
    const { data } = await a.client.from("audit_log").select("id");
    expect(data).toHaveLength(0);
  });
});

describe("verification and right to claim", () => {
  it("a company can claim only when verified with every required document approved and valid", async () => {
    const admin = await makeAdmin();
    const owner = await newCompanyOwner("claim", "regie");
    const can = async () => (await owner.client.rpc("company_can_claim", { target: owner.companyId })).data;

    expect(await can()).toBe(false);

    const docs = [await uploadDoc(owner, "kbis"), await uploadDoc(owner, "urssaf"), await uploadDoc(owner, "rc_pro")];
    for (const d of docs) {
      const { error } = await admin.client.rpc("admin_review_document", { p_document: d.id, p_approve: true, p_reason: "" });
      expect(error).toBeNull();
    }
    expect(await can()).toBe(false); // still pending

    expect((await admin.client.rpc("admin_set_company_status", { p_company: owner.companyId, p_status: "verified", p_reason: "" })).error).toBeNull();
    expect(await can()).toBe(true);

    // An expired document blocks claiming automatically, with no cron involved.
    await service.from("documents").update({ expires_on: "2020-01-01" }).eq("id", docs[2].id);
    expect(await can()).toBe(false);
    const { data: missing } = await owner.client.rpc("missing_documents", { target: owner.companyId });
    expect(missing).toEqual(["rc_pro"]);

    // Suspension also blocks.
    await service.from("documents").update({ expires_on: "2099-01-01" }).eq("id", docs[2].id);
    expect(await can()).toBe(true);
    const { error: noReason } = await admin.client.rpc("admin_set_company_status", { p_company: owner.companyId, p_status: "suspended", p_reason: "" });
    expect(noReason?.message).toMatch(/motif/i);
    await admin.client.rpc("admin_set_company_status", { p_company: owner.companyId, p_status: "suspended", p_reason: "RDV non honoré" });
    expect(await can()).toBe(false);

    // Every admin action is audited.
    const { data: log } = await admin.client.from("audit_log").select("action").eq("target_id", owner.companyId);
    expect(log?.map((l) => l.action)).toEqual(expect.arrayContaining(["company.status"]));
  });

  it("installers also need décennale and RGE", async () => {
    const owner = await newCompanyOwner("installer", "installateur");
    const { data } = await owner.client.rpc("missing_documents", { target: owner.companyId });
    expect(data).toEqual(["kbis", "urssaf", "rc_pro", "decennale", "rge"]);
  });

  it("admins can view a company's files; the free-mode switch is admin-only and audited", async () => {
    const admin = await makeAdmin();
    const owner = await newCompanyOwner("files");
    const d = await uploadDoc(owner, "kbis");
    const { data: url } = await admin.client.storage.from("documents").createSignedUrl(d.path, 60);
    expect(url?.signedUrl).toBeTruthy();

    const { error: denied } = await owner.client.rpc("admin_set_setting", { p_key: "launch_free_mode", p_value: false });
    expect(denied?.code).toBe("42501");
    expect((await admin.client.rpc("admin_set_setting", { p_key: "launch_free_mode", p_value: false })).error).toBeNull();
    const { data: s } = await owner.client.from("app_settings").select("value").eq("key", "launch_free_mode").single();
    expect(s?.value).toBe(false);
    await admin.client.rpc("admin_set_setting", { p_key: "launch_free_mode", p_value: true });
  });
});

describe("members and invitations", () => {
  it("an invited colleague joins the company as member; only the owner manages members", async () => {
    const owner = await newCompanyOwner("team");
    const colleague = await newUser("colleague");
    const { error } = await owner.client
      .from("company_invitations")
      .insert({ company_id: owner.companyId, email: colleague.email, invited_by: owner.id });
    expect(error).toBeNull();

    const { data: invs } = await colleague.client.rpc("my_invitations");
    expect(invs).toHaveLength(1);
    const { error: e2 } = await colleague.client.rpc("accept_invitation", { p_invitation: invs![0].id, p_terms_version: TERMS });
    expect(e2).toBeNull();

    const { data: members } = await colleague.client.from("company_members").select("user_id, role");
    expect(members).toHaveLength(2);
    const { error: e3 } = await colleague.client.rpc("set_company_departments", { p_departments: ["75"] });
    expect(e3?.code).toBe("42501");

    expect((await owner.client.rpc("remove_member", { p_user: colleague.id })).error).toBeNull();
    const { data: after } = await owner.client.from("company_members").select("user_id");
    expect(after).toHaveLength(1);
  });

  it("a stranger cannot accept someone else's invitation", async () => {
    const owner = await newCompanyOwner("inv2");
    const stranger = await newUser("stranger");
    const { data: inv } = await owner.client
      .from("company_invitations")
      .insert({ company_id: owner.companyId, email: "someone-else@test.horszone", invited_by: owner.id })
      .select("id")
      .single();
    const { error } = await stranger.client.rpc("accept_invitation", { p_invitation: inv!.id, p_terms_version: TERMS });
    expect(error?.message).toMatch(/introuvable/);
  });
});

describe("free launch mode", () => {
  it("switching free mode off blocks claims for companies without a subscription, without redeploying", async () => {
    const admin = await makeAdmin();
    const owner = await newCompanyOwner("free");
    await service.from("companies").update({ status: "verified" }).eq("id", owner.companyId);
    await service.from("documents").insert(
      (["kbis", "urssaf", "rc_pro"] as const).map((t) => ({
        company_id: owner.companyId, type: t, storage_path: `${owner.companyId}/${t}.pdf`, expires_on: "2099-01-01", status: "approved" as const,
      })),
    );
    const can = async () => (await owner.client.rpc("company_can_claim", { target: owner.companyId })).data;
    expect(await can()).toBe(true);
    await admin.client.rpc("admin_set_setting", { p_key: "launch_free_mode", p_value: false });
    try {
      expect(await can()).toBe(false);
      await service.from("subscriptions").insert({ company_id: owner.companyId, status: "active" });
      expect(await can()).toBe(true);
    } finally {
      await admin.client.rpc("admin_set_setting", { p_key: "launch_free_mode", p_value: true });
    }
  });
});
