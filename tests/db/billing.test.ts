import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { applyStripeEvent } from "@/lib/billing/sync";
import { newCompanyOwner, newUser, newVerifiedOwner, publish, service } from "./helpers";

const now = () => Math.floor(Date.now() / 1000);
let seq = 0;

function event(type: string, object: Record<string, unknown>): Stripe.Event {
  return { id: `evt_test_${Date.now()}_${seq++}`, type, created: now(), data: { object } } as unknown as Stripe.Event;
}

function subscription(companyId: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `sub_${companyId.slice(0, 8)}`,
    object: "subscription",
    status: "active",
    customer: `cus_${companyId.slice(0, 8)}`,
    cancel_at_period_end: false,
    trial_end: null,
    metadata: { company_id: companyId },
    items: { data: [{ current_period_end: now() + 30 * 86400, quantity: 1, price: { unit_amount: 4900 } }] },
    ...overrides,
  };
}

async function setFreeMode(on: boolean) {
  await service.from("app_settings").update({ value: on }).eq("key", "launch_free_mode");
}

async function canClaim(companyId: string) {
  const { data } = await service.rpc("company_can_claim", { target: companyId });
  return data;
}

describe("monthly subscription (Stripe webhook mirror)", () => {
  beforeAll(() => setFreeMode(false));
  afterAll(() => setFreeMode(true));

  it("free launch mode gives access without subscription; turning it off requires one", async () => {
    const o = await newVerifiedOwner("b-free");
    await setFreeMode(true);
    expect(await canClaim(o.companyId)).toBe(true);
    await setFreeMode(false);
    expect(await canClaim(o.companyId)).toBe(false);
  });

  it("checkout + active subscription grants access, stores price and period end, notifies owner and admin", async () => {
    const o = await newVerifiedOwner("b-active");
    const admin = await newUser("b-admin");
    await service.from("profiles").update({ is_admin: true }).eq("id", admin.id);

    await applyStripeEvent(service, event("checkout.session.completed", {
      mode: "subscription", client_reference_id: o.companyId, customer: `cus_${o.companyId.slice(0, 8)}`,
      subscription: `sub_${o.companyId.slice(0, 8)}`, metadata: {},
    }));
    const { data: pending } = await service.from("subscriptions").select("*").eq("company_id", o.companyId).single();
    expect(pending?.status).toBe("incomplete");
    expect(await canClaim(o.companyId)).toBe(false);

    await applyStripeEvent(service, event("customer.subscription.updated", subscription(o.companyId)));
    const { data: sub } = await service.from("subscriptions").select("*").eq("company_id", o.companyId).single();
    expect(sub?.status).toBe("active");
    expect(sub?.price_cents).toBe(4900);
    expect(new Date(sub!.current_period_end!).getTime()).toBeGreaterThan(Date.now() + 29 * 86400_000);
    expect(await canClaim(o.companyId)).toBe(true);

    const { data: notes } = await service.from("notifications").select("kind").eq("user_id", o.id);
    expect(notes?.some((n) => n.kind === "billing.active")).toBe(true);
    const { data: adminNotes } = await service.from("notifications").select("kind").eq("user_id", admin.id);
    expect(adminNotes?.some((n) => n.kind === "billing.new")).toBe(true);

    // The owner can actually take a RDV now.
    const pub = await newVerifiedOwner("b-pub");
    const { id } = await publish(pub.client);
    const { error } = await o.client.rpc("claim_appointment", { p_appointment: id } as never);
    expect(error).toBeNull();
    await service.from("profiles").update({ is_admin: false }).eq("id", admin.id);
  });

  it("events are idempotent: replaying the same event changes nothing", async () => {
    const o = await newVerifiedOwner("b-idem");
    const e = event("customer.subscription.created", subscription(o.companyId));
    const first = await applyStripeEvent(service, e);
    const second = await applyStripeEvent(service, e);
    expect(first.duplicate).toBeUndefined();
    expect(second.duplicate).toBe(true);
    const { count } = await service.from("notifications").select("*", { count: "exact", head: true })
      .eq("user_id", o.id).eq("kind", "billing.active");
    expect(count).toBe(1);
  });

  it("past_due keeps access during the grace period, then loses it", async () => {
    const o = await newVerifiedOwner("b-pastdue");
    await applyStripeEvent(service, event("customer.subscription.updated", subscription(o.companyId, {
      status: "past_due", items: { data: [{ current_period_end: now() - 2 * 86400, quantity: 1, price: { unit_amount: 4900 } }] },
    })));
    expect(await canClaim(o.companyId)).toBe(true); // 2 days late < 7 days grace
    const { data: notes } = await service.from("notifications").select("kind").eq("user_id", o.id);
    expect(notes?.some((n) => n.kind === "billing.past_due")).toBe(true);

    await service.from("subscriptions").update({ current_period_end: new Date(Date.now() - 8 * 86400_000).toISOString() }).eq("company_id", o.companyId);
    expect(await canClaim(o.companyId)).toBe(false);
  });

  it("scheduled cancellation keeps access until period end; deletion removes it", async () => {
    const o = await newVerifiedOwner("b-cancel");
    await applyStripeEvent(service, event("customer.subscription.created", subscription(o.companyId)));
    await applyStripeEvent(service, event("customer.subscription.updated", subscription(o.companyId, { cancel_at_period_end: true })));
    expect(await canClaim(o.companyId)).toBe(true);
    const { data: notes } = await service.from("notifications").select("kind").eq("user_id", o.id);
    expect(notes?.some((n) => n.kind === "billing.cancel_scheduled")).toBe(true);

    await applyStripeEvent(service, event("customer.subscription.deleted", subscription(o.companyId, { status: "canceled" })));
    expect(await canClaim(o.companyId)).toBe(false);
  });

  it("a subscription without access never bypasses verification or documents", async () => {
    const o = await newCompanyOwner("b-unverified");
    await applyStripeEvent(service, event("customer.subscription.created", subscription(o.companyId)));
    expect(await canClaim(o.companyId)).toBe(false);
  });

  it("invoices are mirrored and only visible to the owner of the company (and admins)", async () => {
    const o = await newVerifiedOwner("b-inv");
    await applyStripeEvent(service, event("customer.subscription.created", subscription(o.companyId)));
    await applyStripeEvent(service, event("invoice.paid", {
      id: `in_${o.companyId.slice(0, 8)}`, number: "HZ-0001", status: "paid", amount_paid: 4900, amount_due: 4900, currency: "eur",
      created: now(), customer: `cus_${o.companyId.slice(0, 8)}`, hosted_invoice_url: "https://invoice.stripe.com/i/x",
      invoice_pdf: "https://pay.stripe.com/invoice/x/pdf", period_start: now(), period_end: now() + 30 * 86400,
      lines: { data: [{ period: { start: now(), end: now() + 30 * 86400 } }] },
      parent: { type: "subscription_details", subscription_details: { subscription: `sub_${o.companyId.slice(0, 8)}`, metadata: { company_id: o.companyId } } },
    }));
    const { data: mine } = await o.client.from("subscription_invoices").select("number, amount_cents, pdf_url");
    expect(mine).toEqual([{ number: "HZ-0001", amount_cents: 4900, pdf_url: "https://pay.stripe.com/invoice/x/pdf" }]);

    const stranger = await newVerifiedOwner("b-stranger");
    const { data: theirs } = await stranger.client.from("subscription_invoices").select("id").eq("company_id", o.companyId);
    expect(theirs).toEqual([]);
  });

  it("users cannot write subscriptions themselves", async () => {
    const o = await newVerifiedOwner("b-hack");
    const { error } = await o.client.from("subscriptions").insert({ company_id: o.companyId, status: "active" });
    expect(error).not.toBeNull();
    expect(await canClaim(o.companyId)).toBe(false);
  });

  it("admin billing overview is admin-only and counts MRR", async () => {
    const o = await newVerifiedOwner("b-ov");
    const { error } = await o.client.rpc("admin_billing_overview");
    expect(error?.message).toMatch(/administrateur/);
    await service.from("profiles").update({ is_admin: true }).eq("id", o.id);
    const { data } = await o.client.rpc("admin_billing_overview").single();
    expect(Number(data?.mrr_cents)).toBeGreaterThan(0);
    await service.from("profiles").update({ is_admin: false }).eq("id", o.id);
  });
});
