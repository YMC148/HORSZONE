import { beforeAll, describe, expect, it } from "vitest";
import { newCompanyOwner, newVerifiedOwner, publishJob, service, setRge } from "./helpers";

type Owner = Awaited<ReturnType<typeof newVerifiedOwner>>;
const PNG = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });

describe("publishing a job", () => {
  let inst: Owner;
  beforeAll(async () => {
    inst = await newVerifiedOwner("job-pub", "installateur");
  });

  it("an installer publishes a fixed-price job", async () => {
    expect((await publishJob(inst.client)).error).toBeNull();
  });

  it("only installers publish jobs", async () => {
    const crew = await newVerifiedOwner("crew-pub", "equipe_pose");
    const regie = await newVerifiedOwner("regie-job", "regie");
    expect((await publishJob(crew.client)).error?.code).toBe("42501");
    expect((await publishJob(regie.client)).error?.code).toBe("42501");
  });

  it("refuses an aided single-family job when the taker would be at rank 3, with a clear message", async () => {
    const { error } = await publishJob(inst.client, { p_is_aided: true, p_aid_types: ["maprimerenov"], p_publisher_rank: 2 });
    expect(error?.message).toMatch(/limite la sous-traitance à 2 rangs/);
    expect(error?.message).toMatch(/rang 3/);
  });

  it("allows rank 2 for the taker (publisher at rank 1) on an aided job", async () => {
    expect((await publishJob(inst.client, { p_is_aided: true, p_aid_types: ["cee"], p_publisher_rank: 1 })).error).toBeNull();
  });

  it("allows a deeper chain when the job is not aided, or not a single-family home", async () => {
    expect((await publishJob(inst.client, { p_publisher_rank: 2 })).error).toBeNull();
    expect((await publishJob(inst.client, { p_is_aided: true, p_aid_types: ["cee"], p_publisher_rank: 2, p_building_type: "autre" })).error).toBeNull();
  });

  it("requires the aid type when aided", async () => {
    expect((await publishJob(inst.client, { p_is_aided: true, p_aid_types: [] })).error).not.toBeNull();
  });
});

describe("claiming a job", () => {
  let inst: Owner;
  beforeAll(async () => {
    inst = await newVerifiedOwner("job-claim-pub", "installateur");
  });

  it("an aided job cannot be taken by a crew without a valid RGE for this kind of work, even via the API", async () => {
    const { id } = await publishJob(inst.client, { p_is_aided: true, p_aid_types: ["maprimerenov"], p_job_type: "pac_air_eau" });
    const crew = await newVerifiedOwner("crew-rge", "equipe_pose");

    await setRge(crew.companyId, "QualiPV"); // wrong qualification for a heat pump
    expect((await crew.client.rpc("claim_job", { p_job: id })).error?.message).toMatch(/RGE/);

    await setRge(crew.companyId, "QualiPAC", "2020-01-01"); // expired
    expect((await crew.client.rpc("claim_job", { p_job: id })).error?.code).toBe("42501");

    // Writing the row directly is impossible too.
    const { data } = await crew.client.from("jobs").update({ status: "claimed", claimed_by_company: crew.companyId }).eq("id", id).select("id");
    expect(data ?? []).toHaveLength(0);

    await setRge(crew.companyId, "QualiPAC");
    expect((await crew.client.rpc("claim_job", { p_job: id })).error).toBeNull();
  });

  it("a non-aided job does not need the RGE matching the work", async () => {
    const { id } = await publishJob(inst.client, { p_job_type: "pac_air_air" });
    const crew = await newVerifiedOwner("crew-norge", "equipe_pose");
    await setRge(crew.companyId, "QualiPV");
    expect((await crew.client.rpc("claim_job", { p_job: id })).error).toBeNull();
  });

  it("only one of several simultaneous crews wins", async () => {
    const crews = await Promise.all([1, 2, 3, 4].map((i) => newVerifiedOwner(`job-race-${i}`, "equipe_pose")));
    const { id } = await publishJob(inst.client);
    const results = await Promise.all(crews.map((c) => c.client.rpc("claim_job", { p_job: id })));
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    for (const r of results.filter((r) => r.error)) expect(r.error!.message).toMatch(/Trop tard/);
  });

  it("an unverified crew cannot take a job", async () => {
    const { id } = await publishJob(inst.client);
    const pending = await newCompanyOwner("job-unv", "equipe_pose");
    expect((await pending.client.rpc("claim_job", { p_job: id })).error?.code).toBe("42501");
  });

  it("a direct offer is visible to and claimable by the chosen crew only", async () => {
    const chosen = await newVerifiedOwner("chosen", "equipe_pose");
    const other = await newVerifiedOwner("not-chosen", "equipe_pose");
    const { id, error } = await publishJob(inst.client, { p_proposed_to: chosen.companyId });
    expect(error).toBeNull();
    expect((await other.client.from("jobs").select("id").eq("id", id)).data).toHaveLength(0);
    expect((await other.client.rpc("claim_job", { p_job: id })).error).not.toBeNull();
    expect((await chosen.client.from("jobs").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await chosen.client.rpc("claim_job", { p_job: id })).error).toBeNull();
  });
});

describe("job follow-up", () => {
  it("planned → started (after client informed) → finished with photos → accepted", async () => {
    const inst = await newVerifiedOwner("follow-pub", "installateur");
    const crew = await newVerifiedOwner("follow-crew", "equipe_pose");
    const { id } = await publishJob(inst.client);
    await crew.client.rpc("claim_job", { p_job: id });

    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "in_progress" })).error?.message).toMatch(/informé son client/);
    expect((await crew.client.rpc("confirm_client_informed", { p_job: id })).error).not.toBeNull(); // only publisher
    expect((await inst.client.rpc("confirm_client_informed", { p_job: id })).error).toBeNull();
    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "in_progress" })).error).toBeNull();

    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "finished", p_photo_paths: [] })).error?.message).toMatch(/photo/);
    const path = `${crew.companyId}/fin-${crypto.randomUUID()}.png`;
    expect((await crew.client.storage.from("photos").upload(path, PNG)).error).toBeNull();
    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "finished", p_photo_paths: [`${inst.companyId}/x.png`] })).error).not.toBeNull();
    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "finished", p_photo_paths: [path] })).error).toBeNull();

    expect((await crew.client.rpc("advance_job", { p_job: id, p_to: "accepted" })).error).not.toBeNull(); // only publisher
    expect((await inst.client.rpc("advance_job", { p_job: id, p_to: "accepted" })).error).toBeNull();
    const { data } = await service.from("jobs").select("status").eq("id", id).single();
    expect(data?.status).toBe("accepted");
  });

  it("chat is limited to the two companies; strangers see nothing", async () => {
    const inst = await newVerifiedOwner("jchat-pub", "installateur");
    const crew = await newVerifiedOwner("jchat-crew", "equipe_pose");
    const stranger = await newVerifiedOwner("jchat-x", "equipe_pose");
    const { id } = await publishJob(inst.client);
    await crew.client.rpc("claim_job", { p_job: id });
    const send = (o: Owner) => o.client.from("messages").insert({ job_id: id, sender_user: o.id, sender_company: o.companyId, body: "Bonjour" });
    expect((await send(crew)).error).toBeNull();
    expect((await send(stranger)).error).not.toBeNull();
    expect((await stranger.client.from("messages").select("id").eq("job_id", id)).data).toHaveLength(0);
    expect((await stranger.client.from("jobs").select("id").eq("id", id)).data).toHaveLength(0);
  });

  it("crews publish availability; others cannot write it", async () => {
    const crew = await newVerifiedOwner("avail", "equipe_pose");
    const inst = await newVerifiedOwner("avail-inst", "installateur");
    const row = { company_id: crew.companyId, department: "31", date_from: "2026-12-01", date_to: "2026-12-05" };
    expect((await crew.client.from("crew_availability").insert(row)).error).toBeNull();
    expect((await inst.client.from("crew_availability").insert(row)).error).not.toBeNull();
    expect((await inst.client.from("crew_availability").select("id").eq("company_id", crew.companyId)).data).toHaveLength(1);
  });
});
