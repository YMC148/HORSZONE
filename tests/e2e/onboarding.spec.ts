import { expect, test } from "@playwright/test";
import { fakeSiren, login } from "./helpers";

const PDF = { name: "kbis.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 e2e") };

test("a pro signs up, sends documents, and the admin verifies the company", async ({ browser }) => {
  const email = `pro-${Date.now()}@test.horszone`;
  const companyName = `Régie E2E ${Date.now() % 100000}`;
  const siren = fakeSiren();

  // 1. Sign up with an e-mail code.
  const pro = await (await browser.newContext()).newPage();
  await login(pro, email);
  await expect(pro).toHaveURL(/\/inscription/);
  await expect(pro.getByRole("heading", { name: "Ton entreprise" })).toBeVisible();

  // 2. Validation errors are explained, and typed values are kept.
  await pro.getByLabel("Ton nom et prénom").fill("Camille Test");
  await pro.getByLabel("SIREN").fill("123456789");
  await pro.getByRole("button", { name: "Créer mon entreprise" }).click();
  await expect(pro.getByText("Ce SIREN n'est pas valide")).toBeVisible();
  await expect(pro.getByLabel("Ton nom et prénom")).toHaveValue("Camille Test");

  // 3. Fill the form properly.
  await pro.getByLabel("SIREN").fill(siren);
  await pro.getByLabel("Raison sociale").fill(companyName);
  await pro.getByText("Régie / call center").click();
  await pro.getByText("Photovoltaïque").click();
  const dep = pro.getByLabel("Départements où tu travailles");
  await dep.fill("gironde");
  await pro.getByRole("button", { name: /33 · Gironde/ }).click();
  await pro.getByRole("checkbox", { name: /J'accepte les conditions/ }).check();
  await pro.getByRole("button", { name: "Créer mon entreprise" }).click();

  await expect(pro).toHaveURL(/\/compte/);
  await expect(pro.getByText("Entreprise créée !")).toBeVisible();
  await expect(pro.getByText("Ajoute tes justificatifs", { exact: true })).toBeVisible();

  // 4. Send the three documents.
  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 300 * 86_400_000).toISOString().slice(0, 10);
  for (const [type, date] of [["kbis", today], ["urssaf", today], ["rc_pro", nextYear]] as const) {
    await pro.goto(`/compte/justificatifs?type=${type}`);
    await pro.getByLabel("Le document").setInputFiles({ ...PDF, name: `${type}.pdf` });
    await pro.locator("#date").fill(date);
    await pro.getByRole("button", { name: "Envoyer le document" }).click();
    await expect(pro.getByText("Document envoyé. On le contrôle rapidement.")).toBeVisible();
  }
  await expect(pro.getByText("Vérification en cours", { exact: true })).toBeVisible();
  await pro.screenshot({ path: "test-results/compte-en-attente.png", fullPage: true });

  // 5. The pro cannot access the admin area.
  await pro.goto("/admin");
  await expect(pro).toHaveURL(/\/rdv/);

  // 6. Admin reviews and verifies.
  const admin = await (await browser.newContext()).newPage();
  await login(admin, "admin@horszone.test");
  await admin.goto("/admin");
  await expect(admin.getByText("Indicateur n°1")).toBeVisible();
  await admin.getByText(companyName).click();
  const approve = admin.getByRole("button", { name: "Valider" });
  for (let left = 3; left > 0; left--) {
    await expect(approve).toHaveCount(left);
    await approve.first().click();
  }
  await expect(approve).toHaveCount(0);
  await admin.getByRole("button", { name: "Vérifier", exact: true }).click();
  await expect(admin.getByText("Statut mis à jour.")).toBeVisible();
  await admin.screenshot({ path: "test-results/admin-verification.png", fullPage: true });

  await admin.goto("/admin/journal");
  await expect(admin.getByText("Statut d'entreprise").first()).toBeVisible();

  // 7. The pro now sees a verified company and no blocking banner.
  await pro.goto("/compte");
  await expect(pro.getByText("Vérifiée", { exact: true })).toBeVisible();
  await expect(pro.getByText("Vérification en cours", { exact: true })).toHaveCount(0);
  await pro.goto("/rdv");
  await pro.screenshot({ path: "test-results/rdv.png", fullPage: true });
});

test("anonymous visitors are sent to the login page; the app is installable", async ({ page, request }) => {
  await page.goto("/compte");
  await expect(page).toHaveURL(/\/connexion/);
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  expect((await request.get("/sw.js")).ok()).toBe(true);
  await page.screenshot({ path: "test-results/connexion.png", fullPage: true });
});
