import { expect, test } from "@playwright/test";
import Stripe from "stripe";
import pg from "pg";
import { login } from "./helpers";

const DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const WEBHOOK_SECRET = "whsec_local_test_secret"; // same value as STRIPE_WEBHOOK_SECRET in .env.local

async function sql(query: string, params: unknown[] = []) {
  const client = new pg.Client({ connectionString: DB });
  await client.connect();
  try {
    return (await client.query(query, params)).rows;
  } finally {
    await client.end();
  }
}

async function sendWebhook(request: import("@playwright/test").APIRequestContext, type: string, object: unknown) {
  const payload = JSON.stringify({ id: `evt_e2e_${Date.now()}_${Math.random()}`, object: "event", type, created: Math.floor(Date.now() / 1000), data: { object } });
  const header = new Stripe("sk_test_unused").webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return request.post("/api/stripe/webhook", { data: payload, headers: { "stripe-signature": header, "content-type": "application/json" } });
}

test.afterAll(async () => {
  await sql(`update public.app_settings set value = 'true'::jsonb where key = 'launch_free_mode'`);
});

test("monthly subscription: paywall, Stripe webhook activation, invoice in the app", async ({ page, request }) => {
  const [{ id: companyId }] = await sql(`select id from public.companies where siren = '999990013'`);
  await sql(`delete from public.subscriptions where company_id = $1`, [companyId]);
  await sql(`delete from public.subscription_invoices where company_id = $1`, [companyId]);
  await sql(`update public.app_settings set value = 'false'::jsonb where key = 'launch_free_mode'`);

  await login(page, "regie@horszone.test");
  await page.goto("/rdv");
  await expect(page.getByText("Abonnement nécessaire")).toBeVisible();
  await page.getByRole("link", { name: "Voir l'abonnement" }).click();
  await expect(page.getByRole("heading", { name: "Mon abonnement" })).toBeVisible();
  await expect(page.getByText("49,00 €")).toBeVisible();
  await expect(page.getByRole("button", { name: /Commencer l'essai gratuit de 14 jours/ })).toBeVisible();

  // A forged webhook is refused.
  const forged = await request.post("/api/stripe/webhook", { data: "{}", headers: { "stripe-signature": "t=1,v1=bad" } });
  expect(forged.status()).toBe(400);

  const now = Math.floor(Date.now() / 1000);
  const sub = {
    id: "sub_e2e_regie", object: "subscription", status: "active", customer: "cus_e2e_regie", cancel_at_period_end: false, trial_end: null,
    metadata: { company_id: companyId },
    items: { data: [{ current_period_end: now + 30 * 86400, quantity: 1, price: { unit_amount: 4900 } }] },
  };
  expect((await sendWebhook(request, "customer.subscription.created", sub)).status()).toBe(200);
  expect((await sendWebhook(request, "invoice.paid", {
    id: "in_e2e_regie", object: "invoice", number: "HZ-E2E-0001", status: "paid", amount_paid: 4900, amount_due: 4900, currency: "eur",
    created: now, customer: "cus_e2e_regie", invoice_pdf: "https://pay.stripe.com/invoice/e2e/pdf", hosted_invoice_url: null,
    period_start: now, period_end: now + 30 * 86400, lines: { data: [] },
    parent: { type: "subscription_details", subscription_details: { subscription: "sub_e2e_regie", metadata: { company_id: companyId } } },
  })).status()).toBe(200);

  await page.reload();
  await expect(page.getByText("Actif", { exact: true })).toBeVisible();
  await expect(page.getByText(/Prochain prélèvement le/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Gérer mon abonnement" })).toBeVisible();
  await expect(page.getByText("N° HZ-E2E-0001")).toBeVisible();
  await expect(page.getByRole("link", { name: "PDF" })).toHaveAttribute("href", "https://pay.stripe.com/invoice/e2e/pdf");
  await page.screenshot({ path: "test-results/abonnement.png", fullPage: true });

  await page.goto("/rdv");
  await expect(page.getByText("Abonnement nécessaire")).toHaveCount(0);

  // Admin sees the subscriber and the monthly recurring revenue.
  const admin = await (await page.context().browser()!.newContext()).newPage();
  await login(admin, "admin@horszone.test");
  await admin.goto("/admin/abonnements");
  await expect(admin.getByText("Régie Soleil Conseil")).toBeVisible();
  await expect(admin.getByText("Revenu mensuel récurrent")).toBeVisible();
  await admin.screenshot({ path: "test-results/admin-abonnements.png", fullPage: true });

  await sql(`delete from public.subscriptions where company_id = $1`, [companyId]);
});
