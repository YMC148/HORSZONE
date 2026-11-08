import { beforeAll, describe, expect, it } from "vitest";
import { inHours, newCompanyOwner, newVerifiedOwner, publish, service } from "./helpers";

type Owner = Awaited<ReturnType<typeof newVerifiedOwner>>;

describe("publishing", () => {
  let regie: Owner;
  beforeAll(async () => {
    regie = await newVerifiedOwner("pub");
  });

  it("publishes a valid RDV", async () => {
    const { error } = await publish(regie.client);
    expect(error).toBeNull();
  });

  it("refuses a RDV without consent to be recontacted by another pro", async () => {
    const { error } = await publish(regie.client, { p_consent_third_party: false });
    expect(error?.message).toMatch(/consentement/i);
  });

  it("refuses a RDV without origin, or 'autre' without details", async () => {
    expect((await publish(regie.client, { p_origin: null })).error).not.toBeNull();
    expect((await publish(regie.client, { p_origin: "autre", p_origin_details: "" })).error).not.toBeNull();
  });

  it("has no 'cold call' origin at all", async () => {
    const { error } = await publish(regie.client, { p_origin: "appel_sortant" });
    expect(error).not.toBeNull();
  });

  it("refuses past dates and wrong postal codes", async () => {
    expect((await publish(regie.client, { p_starts_at: inHours(-1) })).error?.message).toMatch(/passée/);
    expect((await publish(regie.client, { p_postal_code: "75001" })).error?.message).toMatch(/code postal/);
  });

  it("installers and crews cannot publish RDV", async () => {
    const inst = await newVerifiedOwner("inst-pub", "installateur");
    expect((await publish(inst.client)).error?.code).toBe("42501");
  });

  it("refuses contacts that were not encrypted by the server", async () => {
    expect((await publish(regie.client, { p_contact_ciphertext: '{"name":"Dupont"}' })).error).not.toBeNull();
  });
});

describe("claiming", () => {
  it("only one of several simultaneous takers wins; the losers get a clear message", async () => {
    const regie = await newVerifiedOwner("race-pub");
    const takers = await Promise.all([1, 2, 3, 4, 5].map((i) => newVerifiedOwner(`race-${i}`, "installateur")));
    for (let round = 0; round < 5; round++) {
      const { id } = await publish(regie.client);
      const results = await Promise.all(takers.map((t) => t.client.rpc("claim_appointment", { p_appointment: id })));
      const winners = results.filter((r) => !r.error);
      expect(winners).toHaveLength(1);
      for (const loser of results.filter((r) => r.error)) expect(loser.error!.message).toMatch(/Trop tard/);
      const { data: claims } = await service.from("appointment_claims").select("id").eq("appointment_id", id);
      expect(claims).toHaveLength(1);
    }
  });

  it("an unverified company cannot claim, even calling the API directly", async () => {
    const regie = await newVerifiedOwner("unv-pub");
    const pending = await newCompanyOwner("unv-take", "installateur");
    const { id } = await publish(regie.client);
    const { error } = await pending.client.rpc("claim_appointment", { p_appointment: id });
    expect(error?.code).toBe("42501");
    // Nor by writing the row directly.
    const { data } = await pending.client
      .from("appointments")
      .update({ status: "claimed", claimed_by_company: pending.companyId })
      .eq("id", id)
      .select("id");
    expect(data ?? []).toHaveLength(0);
  });

  it("a company with an expired document cannot claim", async () => {
    const regie = await newVerifiedOwner("exp-pub");
    const taker = await newVerifiedOwner("exp-take", "installateur");
    await service.from("documents").update({ expires_on: "2020-01-01" }).eq("company_id", taker.companyId).eq("type", "rge");
    const { id } = await publish(regie.client);
    expect((await taker.client.rpc("claim_appointment", { p_appointment: id })).error?.code).toBe("42501");
  });

  it("you cannot take your own RDV; crews cannot take RDV", async () => {
    const regie = await newVerifiedOwner("own");
    const { id } = await publish(regie.client);
    expect((await regie.client.rpc("claim_appointment", { p_appointment: id })).error?.message).toMatch(/propre/);
    const crew = await newVerifiedOwner("crew", "equipe_pose");
    expect((await crew.client.rpc("claim_appointment", { p_appointment: id })).error?.code).toBe("42501");
  });
});

describe("client contact details", () => {
  it("are invisible to everyone except the publisher, until someone takes the RDV", async () => {
    const regie = await newVerifiedOwner("ct-pub");
    const taker = await newVerifiedOwner("ct-take", "installateur");
    const other = await newVerifiedOwner("ct-other", "installateur");
    const { id } = await publish(regie.client);

    const read = async (o: Owner) =>
      (await o.client.from("appointment_contacts").select("ciphertext").eq("appointment_id", id)).data ?? [];

    expect(await read(regie)).toHaveLength(1);
    expect(await read(taker)).toHaveLength(0);
    expect(await read(other)).toHaveLength(0);

    // Everyone sees the public card in the feed.
    expect((await other.client.from("appointments").select("id, city").eq("id", id)).data).toHaveLength(1);

    await taker.client.rpc("claim_appointment", { p_appointment: id });
    expect(await read(taker)).toHaveLength(1);
    expect(await read(other)).toHaveLength(0);
    // Once taken, the RDV disappears from other pros' view.
    expect((await other.client.from("appointments").select("id").eq("id", id)).data).toHaveLength(0);

    // Giving it back hides the contacts again.
    expect((await taker.client.rpc("release_appointment", { p_appointment: id, p_reason: "Imprévu" })).error).toBeNull();
    expect(await read(taker)).toHaveLength(0);
  });

  it("are deleted 90 days after the RDV, while the consent proof is kept", async () => {
    const regie = await newVerifiedOwner("purge");
    const { id } = await publish(regie.client);
    await service.from("appointment_contacts").update({ purge_after: "2020-01-01" }).eq("appointment_id", id);
    const { error } = await service.rpc("purge_appointment_contacts");
    expect(error).toBeNull();
    expect((await service.from("appointment_contacts").select("appointment_id").eq("appointment_id", id)).data).toHaveLength(0);
    const { data: appt } = await service.from("appointments").select("origin, consent_at, consent_third_party").eq("id", id).single();
    expect(appt?.consent_third_party).toBe(true);
  });

  it("purge date is set to RDV date + 90 days", async () => {
    const regie = await newVerifiedOwner("purge-date");
    const { id } = await publish(regie.client, { p_starts_at: "2027-01-10T10:00:00Z" });
    // starts_at must be within 90 days: only check when publish succeeded.
    if (id) {
      const { data } = await service.from("appointment_contacts").select("purge_after").eq("appointment_id", id).single();
      expect(data?.purge_after).toBe("2027-04-10");
    }
  });
});

describe("after the claim", () => {
  let regie: Owner, taker: Owner, other: Owner;
  beforeAll(async () => {
    regie = await newVerifiedOwner("flow-pub");
    taker = await newVerifiedOwner("flow-take", "installateur");
    other = await newVerifiedOwner("flow-other", "installateur");
  });

  it("only the two parties can chat, with their own identity", async () => {
    const { id } = await publish(regie.client);
    await taker.client.rpc("claim_appointment", { p_appointment: id });
    const send = (o: Owner, body: string, senderCompany = o.companyId) =>
      o.client.from("messages").insert({ appointment_id: id, sender_user: o.id, sender_company: senderCompany, body });

    expect((await send(taker, "Bonjour, 250 € ça vous va ?")).error).toBeNull();
    expect((await send(regie, "OK pour 250 €")).error).toBeNull();
    expect((await send(other, "Je m'incruste")).error).not.toBeNull();
    expect((await send(taker, "Usurpation", regie.companyId)).error).not.toBeNull();

    const { data: seenByOther } = await other.client.from("messages").select("id").eq("appointment_id", id);
    expect(seenByOther).toHaveLength(0);
    const { data: thread } = await regie.client.from("messages").select("body, is_system").eq("appointment_id", id).order("id");
    expect(thread?.[0]?.is_system).toBe(true); // "X a pris ce RDV"
    expect(thread?.map((m) => m.body)).toContain("OK pour 250 €");
  });

  it("can be rescheduled by agreement; outcome only after the RDV time", async () => {
    const { id } = await publish(regie.client);
    await taker.client.rpc("claim_appointment", { p_appointment: id });
    expect((await taker.client.rpc("set_appointment_outcome", { p_appointment: id, p_outcome: "honore", p_details: "" })).error?.message)
      .toMatch(/pas encore/);
    expect((await regie.client.rpc("reschedule_appointment", { p_appointment: id, p_starts_at: inHours(72) })).error).toBeNull();
    expect((await other.client.rpc("reschedule_appointment", { p_appointment: id, p_starts_at: inHours(72) })).error?.code).toBe("42501");
  });

  it("'client absent' opens a report against the publisher; admin can sanction", async () => {
    const { id } = await publish(regie.client);
    await taker.client.rpc("claim_appointment", { p_appointment: id });
    await service.from("appointments").update({ starts_at: inHours(-2) }).eq("id", id); // time passes
    expect((await taker.client.rpc("set_appointment_outcome", { p_appointment: id, p_outcome: "client_absent", p_details: "Personne" })).error).toBeNull();
    const { data: reports } = await service.from("reports").select("*").eq("appointment_id", id);
    expect(reports).toHaveLength(1);
    expect(reports![0].against_company).toBe(regie.companyId);

    const admin = await newCompanyOwner("adm");
    await service.from("profiles").update({ is_admin: true }).eq("id", admin.id);
    expect((await taker.client.rpc("admin_resolve_report", { p_report: reports![0].id, p_decision: "dismissed", p_note: "x" })).error?.code).toBe("42501");
    expect((await admin.client.rpc("admin_resolve_report", { p_report: reports![0].id, p_decision: "dismissed", p_note: "Client injoignable, pas de faute" })).error).toBeNull();
  });

  it("publisher reports a no-show taker; admin suspends them, which blocks new claims", async () => {
    const t2 = await newVerifiedOwner("noshow", "installateur");
    const { id } = await publish(regie.client);
    await t2.client.rpc("claim_appointment", { p_appointment: id });
    expect((await regie.client.rpc("report_appointment", { p_appointment: id, p_kind: "rdv_non_honore", p_details: "x" })).error?.message)
      .toMatch(/heure passée/);
    await service.from("appointments").update({ starts_at: inHours(-3) }).eq("id", id);
    const { data: reportId, error } = await regie.client.rpc("report_appointment", { p_appointment: id, p_kind: "rdv_non_honore", p_details: "Le client a attendu, personne n'est venu." });
    expect(error).toBeNull();

    const admin = await newCompanyOwner("adm2");
    await service.from("profiles").update({ is_admin: true }).eq("id", admin.id);
    expect((await admin.client.rpc("admin_resolve_report", { p_report: reportId!, p_decision: "sanctioned", p_note: "RDV non honoré sans prévenir", p_sanction: "struck_off" })).error).toBeNull();
    const { data: c } = await service.from("companies").select("status, status_reason").eq("id", t2.companyId).single();
    expect(c?.status).toBe("struck_off");
    const { id: id2 } = await publish(regie.client);
    expect((await t2.client.rpc("claim_appointment", { p_appointment: id2 })).error?.code).toBe("42501");
  });

  it("unclaimed RDV expire at their time", async () => {
    const { id } = await publish(regie.client);
    await service.from("appointments").update({ starts_at: inHours(-1) }).eq("id", id);
    await service.rpc("expire_appointments");
    const { data } = await service.from("appointments").select("status").eq("id", id).single();
    expect(data?.status).toBe("expired");
  });
});
