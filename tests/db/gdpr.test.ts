import { describe, expect, it } from "vitest";
import { newUser, newVerifiedOwner, publish, service, TERMS } from "./helpers";

describe("account deletion", () => {
  it("last member: company closed, open RDV cancelled with contacts erased, consent proof kept, login deleted", async () => {
    const o = await newVerifiedOwner("gdpr-solo");
    const { id } = await publish(o.client);
    await o.client.from("profiles").update({ full_name: "Jean Perso", phone: "0600000000" }).eq("id", o.id);

    const { data, error } = await o.client.rpc("prepare_account_deletion");
    expect(error).toBeNull();
    expect(data).toBe("company_closed");
    expect((await service.auth.admin.deleteUser(o.id)).error).toBeNull();

    expect((await service.from("profiles").select("id").eq("id", o.id)).data).toHaveLength(0);
    const { data: c } = await service.from("companies").select("status").eq("id", o.companyId).single();
    expect(c?.status).toBe("struck_off");
    const { data: a } = await service.from("appointments").select("status, created_by, consent_third_party, origin").eq("id", id).single();
    expect(a).toMatchObject({ status: "cancelled", created_by: null, consent_third_party: true });
    expect((await service.from("appointment_contacts").select("appointment_id").eq("appointment_id", id)).data).toHaveLength(0);
    const { data: log } = await service.from("audit_log").select("action").eq("target_id", o.id);
    expect(log?.map((l) => l.action)).toContain("account.delete");
  });

  it("owner with colleagues: the oldest colleague becomes owner, company keeps running", async () => {
    const o = await newVerifiedOwner("gdpr-team");
    const colleague = await newUser("gdpr-colleague");
    await o.client.from("company_invitations").insert({ company_id: o.companyId, email: colleague.email, invited_by: o.id });
    const { data: inv } = await colleague.client.rpc("my_invitations");
    await colleague.client.rpc("accept_invitation", { p_invitation: inv![0].id, p_terms_version: TERMS });

    expect((await o.client.rpc("prepare_account_deletion")).data).toBe("transferred");
    await service.auth.admin.deleteUser(o.id);
    const { data: m } = await service.from("company_members").select("user_id, role").eq("company_id", o.companyId);
    expect(m).toEqual([{ user_id: colleague.id, role: "owner" }]);
    const { data: c } = await service.from("companies").select("status").eq("id", o.companyId).single();
    expect(c?.status).toBe("verified");
  });
});
