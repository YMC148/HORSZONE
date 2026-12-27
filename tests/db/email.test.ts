import { describe, expect, it } from "vitest";
import { dispatchPendingEmail, type Mail } from "@/lib/email/dispatch";
import { buildDigest } from "@/lib/email/digest";
import { newVerifiedOwner, publish, service } from "./helpers";

function collector() {
  const mails: Mail[] = [];
  return { mails, send: async (m: Mail) => (mails.push(m), true) };
}

describe("e-mail alerts", () => {
  it("new RDV are e-mailed as one digest per user, respecting opt-out and the digest gap", async () => {
    // Drain anything pending from other tests.
    await service.from("notifications").update({ email_status: "skipped" }).eq("email_status", "pending");

    const pub = await newVerifiedOwner("e-pub");
    const fan = await newVerifiedOwner("e-fan", "installateur");
    const quiet = await newVerifiedOwner("e-quiet", "installateur");
    await service.from("profiles").update({ notify_email: false }).eq("id", quiet.id);
    // Setup notifications (company verified…) are not what this test is about.
    await service.from("notifications").update({ email_status: "skipped" }).eq("email_status", "pending");

    await publish(pub.client);
    await publish(pub.client, { p_city: "Mérignac", p_postal_code: "33700" });

    const c = collector();
    await dispatchPendingEmail(service, c.send, "https://app.test");
    const toFan = c.mails.filter((m) => m.to === fan.email);
    expect(toFan).toHaveLength(1);
    expect(toFan[0].subject).toBe("2 nouvelles annonces dans tes départements");
    expect(toFan[0].html).toContain("https://app.test/rdv/");
    expect(c.mails.some((m) => m.to === quiet.email)).toBe(false);
    expect(c.mails.some((m) => m.to === pub.email)).toBe(false);

    // A third RDV right after waits for the gap; an important event does not.
    await publish(pub.client, { p_city: "Talence", p_postal_code: "33400" });
    const c2 = collector();
    const r2 = await dispatchPendingEmail(service, c2.send, "https://app.test");
    expect(c2.mails.some((m) => m.to === fan.email)).toBe(false);
    expect(r2.deferred).toBeGreaterThan(0);

    const later = new Date(Date.now() + 11 * 60_000);
    const c3 = collector();
    await dispatchPendingEmail(service, c3.send, "https://app.test", later);
    expect(c3.mails.filter((m) => m.to === fan.email)).toHaveLength(1);
  });

  it("important events are always e-mailed, and a failed send is retried", async () => {
    await service.from("notifications").update({ email_status: "skipped" }).eq("email_status", "pending");
    const pub = await newVerifiedOwner("e-claim-pub");
    await service.from("profiles").update({ notify_email: false }).eq("id", pub.id);
    const taker = await newVerifiedOwner("e-claim-taker", "installateur");
    await service.from("notifications").update({ email_status: "skipped" }).eq("email_status", "pending");
    const { id } = await publish(pub.client);
    await taker.client.rpc("claim_appointment", { p_appointment: id } as never);

    const failing = async () => false;
    await dispatchPendingEmail(service, failing, "https://app.test");
    const c = collector();
    await dispatchPendingEmail(service, c.send, "https://app.test");
    const toPub = c.mails.filter((m) => m.to === pub.email);
    expect(toPub).toHaveLength(1);
    expect(toPub[0].subject).toBe("Ton RDV a été pris");
  });

  it("escapes user content in the HTML", () => {
    const { html } = buildDigest([{ kind: "rdv.new", title: "<script>x</script>", body: "a & b", url: "/rdv/1" }], "https://s");
    expect(html).not.toContain("<script>x");
    expect(html).toContain("&lt;script&gt;");
  });
});
