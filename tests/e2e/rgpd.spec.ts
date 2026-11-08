import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fakeSiren, login } from "./helpers";

test("a user downloads their data, then deletes their account", async ({ page }) => {
  const email = `rgpd-${Date.now()}@test.horszone`;
  await login(page, email);
  await page.getByLabel("Ton nom et prénom").fill("Alex RGPD");
  await page.getByLabel("SIREN").fill(fakeSiren());
  await page.getByLabel("Raison sociale").fill("RGPD Test SAS");
  await page.getByText("Commercial indépendant").click();
  await page.getByText("Batterie").click();
  await page.getByLabel("Départements où tu travailles").fill("75");
  await page.getByRole("button", { name: /75 · Paris/ }).click();
  await page.getByRole("checkbox", { name: /J'accepte les conditions/ }).check();
  await page.getByRole("button", { name: "Créer mon entreprise" }).click();
  await expect(page).toHaveURL(/\/compte/);

  await page.getByRole("link", { name: /Mes données personnelles/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /Télécharger/ }).click();
  const file = await (await download).path();
  const data = JSON.parse(await readFile(file, "utf8"));
  expect(data.account.email).toBe(email);
  expect(data.profile.full_name).toBe("Alex RGPD");
  expect(data.company.company.name).toBe("RGPD Test SAS");
  expect(data.terms_acceptances).toHaveLength(1);

  await page.getByLabel("Tape SUPPRIMER pour confirmer").fill("oui");
  await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
  await expect(page.getByText("Tape SUPPRIMER en majuscules pour confirmer.")).toBeVisible();
  await page.getByLabel("Tape SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await page.getByRole("button", { name: "Supprimer définitivement mon compte" }).click();
  await expect(page).toHaveURL(/\/connexion\?compte=supprime/);
  await expect(page.getByText("Ton compte a été supprimé.")).toBeVisible();

  // Logging in again with the same e-mail starts from scratch.
  await login(page, email);
  await expect(page).toHaveURL(/\/inscription/);
});
