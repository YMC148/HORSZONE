import { describe, expect, it } from "vitest";
import { newCompanyOwner, newVerifiedOwner, publish, publishJob, service, inHours, setRge } from "./helpers";

async function titles(userId: string) {
  const { data } = await service.from("notifications").select("kind, title, body, url").eq("user_id", userId).order("id");
  return data ?? [];
}

describe("notifications", () => {
  it("a new RDV notifies pros covering the department, not the publisher nor other departments nor crews", async () => {
    const regie = await newVerifiedOwner("n-pub");
    const inDep = await newVerifiedOwner("n-in", "installateur"); // department 33 by default
    const crew = await newVerifiedOwner("n-crew", "equipe_pose");
    const other = await newVerifiedOwner("n-other", "installateur");
    await service.from("company_departments").update({ department: "75" }).eq("company_id", other.companyId);
    const suspended = await newVerifiedOwner("n-susp", "installateur");
    await service.from("companies").update({ status: "suspended" }).eq("id", suspended.companyId);

    const { id } = await publish(regie.client);
    expect((await titles(inDep.id)).some((n) => n.kind === "rdv.new" && n.url === `/rdv/${id}`)).toBe(true);
    expect((await titles(regie.id)).some((n) => n.kind === "rdv.new" && n.url === `/rdv/${id}`)).toBe(false);
    expect((await titles(crew.id)).some((n) => n.url === `/rdv/${id}`)).toBe(false);
    expect((await titles(other.id)).some((n) => n.url === `/rdv/${id}`)).toBe(false);
    expect((await titles(suspended.id)).some((n) => n.url === `/rdv/${id}`)).toBe(false);
  });

  it("users who turned alerts off get no new-listing notification", async () => {
    const regie = await newVerifiedOwner("n-off-pub");
    const quiet = await newVerifiedOwner("n-off", "installateur");
    await quiet.client.from("profiles").update({ notify_new_listings: false }).eq("id", quiet.id);
    const { id } = await publish(regie.client);
    expect((await titles(quiet.id)).some((n) => n.url === `/rdv/${id}`)).toBe(false);
  });

  it("the publisher is notified when their RDV is taken, and each side on new messages", async () => {
    const regie = await newVerifiedOwner("n-claim-pub");
    const taker = await newVerifiedOwner("n-claim-take", "installateur");
    const { id } = await publish(regie.client);
    await taker.client.rpc("claim_appointment", { p_appointment: id });
    expect((await titles(regie.id)).some((n) => n.kind === "rdv.claimed" && n.body.includes("Test n-claim-take"))).toBe(true);

    await taker.client.from("messages").insert({ appointment_id: id, sender_user: taker.id, sender_company: taker.companyId, body: "250 € ?" });
    expect((await titles(regie.id)).some((n) => n.kind === "message" && n.body === "250 € ?")).toBe(true);
    expect((await titles(taker.id)).some((n) => n.kind === "message")).toBe(false);
  });

  it("a direct job offer only notifies the chosen crew", async () => {
    const inst = await newVerifiedOwner("n-job-pub", "installateur");
    const chosen = await newVerifiedOwner("n-chosen", "equipe_pose");
    const notChosen = await newVerifiedOwner("n-notchosen", "equipe_pose");
    const { id } = await publishJob(inst.client, { p_proposed_to: chosen.companyId });
    expect((await titles(chosen.id)).some((n) => n.url === `/chantiers/${id}` && n.title.includes("proposé pour toi"))).toBe(true);
    expect((await titles(notChosen.id)).some((n) => n.url === `/chantiers/${id}`)).toBe(false);
  });

  it("users only read their own notifications", async () => {
    const a = await newVerifiedOwner("n-rls-a");
    const b = await newVerifiedOwner("n-rls-b", "installateur");
    await publish(a.client); // notifies b
    const { data: seenByA } = await a.client.from("notifications").select("user_id");
    expect((seenByA ?? []).every((n) => n.user_id === a.id)).toBe(true);
    const { data: own } = await b.client.from("notifications").select("id");
    expect((own ?? []).length).toBeGreaterThan(0);
    // Cannot forge a notification for someone else.
    const { error } = await a.client.from("notifications").insert({ user_id: b.id, kind: "x", title: "x" } as never);
    expect(error).not.toBeNull();
  });

  it("company verification notifies its members", async () => {
    const o = await newCompanyOwner("n-verif");
    await service.from("companies").update({ status: "verified" }).eq("id", o.companyId);
    expect((await titles(o.id)).some((n) => n.title.startsWith("Ton entreprise est vérifiée"))).toBe(true);
  });
});

describe("document expiry alerts", () => {
  it("alerts once for a document expiring within 30 days", async () => {
    const o = await newVerifiedOwner("exp-alert");
    const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await service.from("documents").update({ expires_on: soon }).eq("company_id", o.companyId).eq("type", "rc_pro");
    await service.rpc("document_expiry_alerts");
    await service.rpc("document_expiry_alerts");
    const alerts = (await titles(o.id)).filter((n) => n.kind === "document.expiring");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toMatch(/RC pro/);
  });

  it("does not alert when a newer valid document was already sent", async () => {
    const o = await newVerifiedOwner("exp-renewed");
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await service.from("documents").update({ expires_on: soon }).eq("company_id", o.companyId).eq("type", "kbis");
    await service.from("documents").insert({ company_id: o.companyId, type: "kbis", storage_path: `${o.companyId}/k2.pdf`, expires_on: "2099-01-01", status: "pending" });
    await service.rpc("document_expiry_alerts");
    expect((await titles(o.id)).some((n) => n.kind === "document.expiring")).toBe(false);
  });

  it("scheduled jobs are registered in the database", async () => {
    const { data, error } = await service.schema("cron" as never).from("job").select("jobname");
    if (error) return; // cron schema not exposed through the API: covered by the migration itself
    const names = (data as { jobname: string }[]).map((j) => j.jobname);
    expect(names).toEqual(expect.arrayContaining(["horszone-purge-contacts", "horszone-expire-appointments", "horszone-document-expiry-alerts"]));
  });
});

describe("reliability", () => {
  it("is 'new' below 3 known outcomes, then completed / (completed + sanctioned)", async () => {
    const regie = await newVerifiedOwner("rel-pub");
    const taker = await newVerifiedOwner("rel-take", "installateur");
    const get = async () => (await taker.client.rpc("company_reliability", { p_companies: [taker.companyId] })).data![0];

    for (let i = 0; i < 3; i++) {
      const { id } = await publish(regie.client);
      await taker.client.rpc("claim_appointment", { p_appointment: id });
      await service.from("appointments").update({ starts_at: inHours(-1) }).eq("id", id);
      await taker.client.rpc("set_appointment_outcome", { p_appointment: id, p_outcome: i === 0 ? "signe" : "honore", p_details: "" });
      if (i === 1) expect((await get()).score).toBeNull();
    }
    expect(await get()).toMatchObject({ completed: 3, sanctioned: 0, score: 100 });

    await service.from("reports").insert({ reporter_company: regie.companyId, against_company: taker.companyId, kind: "rdv_non_honore", status: "sanctioned" });
    expect(await get()).toMatchObject({ completed: 3, sanctioned: 1, score: 75 });
  });

  it("counts accepted jobs for both sides", async () => {
    const inst = await newVerifiedOwner("rel-job", "installateur");
    const crew = await newVerifiedOwner("rel-crew", "equipe_pose");
    await setRge(crew.companyId, "QualiPV");
    const { id } = await publishJob(inst.client);
    await crew.client.rpc("claim_job", { p_job: id });
    await service.from("jobs").update({ status: "accepted" }).eq("id", id);
    const { data } = await inst.client.rpc("company_reliability", { p_companies: [inst.companyId, crew.companyId] });
    expect(data?.map((r) => r.completed)).toEqual([1, 1]);
  });
});
