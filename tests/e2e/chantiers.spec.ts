import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const PHOTO = "tests/e2e/fixtures/fin-chantier.jpg";

test("installer publishes an aided job (rank rule), a RGE crew takes it, follow-up to acceptance", async ({ browser }) => {
  const city = `Talence ${Date.now() % 10000}`;
  const inst = await (await browser.newContext()).newPage();
  await login(inst, "installateur2@horszone.test");
  await inst.goto("/publier");
  await expect(inst.getByRole("heading", { name: "Publier un chantier" })).toBeVisible();

  await inst.getByText("Photovoltaïque").click();
  await inst.getByLabel("Puissance ou modèle").fill("6 kWc, 15 panneaux");
  await inst.getByLabel("Code postal").fill("33400");
  await inst.getByLabel("Ville").fill(city);
  await inst.getByLabel("Durée (jours)").fill("1");
  await inst.getByLabel("Prix au forfait (€ HT)").fill("1500");
  await inst.getByRole("radio", { name: "Oui", exact: true }).first().check(); // aided
  await inst.getByText("MaPrimeRénov'").click();

  // Rank 2 publisher on an aided single-family job → refused with an explanation.
  await inst.getByLabel("Ton rang de sous-traitance").selectOption("2");
  await expect(inst.getByText("la loi limite la sous-traitance à 2 rangs")).toBeVisible();
  await expect(inst.getByRole("button", { name: "Publier le chantier" })).toBeDisabled();
  await inst.screenshot({ path: "test-results/chantier-rang-refuse.png", fullPage: true });

  await inst.getByLabel("Ton rang de sous-traitance").selectOption("1");
  await expect(inst.getByText("la loi limite la sous-traitance à 2 rangs")).toHaveCount(0);
  await inst.getByRole("button", { name: "Publier le chantier" }).click();
  await expect(inst.getByText("Chantier publié !")).toBeVisible();
  const jobUrl = inst.url();

  // An unverified crew sees it but cannot take it.
  const pending = await (await browser.newContext()).newPage();
  await login(pending, "pose@horszone.test");
  await pending.goto(jobUrl.replace(/\?.*$/, ""));
  await expect(pending.getByRole("button", { name: "Je prends ce chantier" })).toBeDisabled();

  // The verified crew with QualiPV takes it from the feed.
  const crew = await (await browser.newContext()).newPage();
  await login(crew, "pose2@horszone.test");
  await crew.goto("/chantiers");
  await crew.getByRole("link", { name: new RegExp(city) }).click();
  await expect(crew.getByText("Rang du preneur")).toBeVisible();
  await expect(crew.getByText("Rang 2")).toBeVisible();
  await crew.getByRole("button", { name: "Je prends ce chantier" }).click();
  await expect(crew.getByText(/a pris ce chantier en sous-traitance au forfait/)).toBeVisible();

  // The crew cannot start until the installer confirms the client was informed.
  await expect(crew.getByRole("button", { name: "Démarrer le chantier" })).toBeDisabled();
  await inst.reload();
  await expect(inst.getByText("Rappel : informe ton client de la sous-traitance")).toBeVisible();
  await inst.screenshot({ path: "test-results/chantier-rappel.png", fullPage: true });
  await inst.getByRole("button", { name: "J'ai informé mon client" }).click();
  await expect(inst.getByText(/Client informé de la sous-traitance/)).toBeVisible();

  await crew.reload();
  await crew.getByRole("button", { name: "Démarrer le chantier" }).click();
  await expect(crew.getByRole("button", { name: "Déclarer le chantier terminé" })).toBeVisible();
  await crew.getByLabel("Photos de fin de chantier").setInputFiles(PHOTO);
  await crew.getByRole("button", { name: "Déclarer le chantier terminé" }).click();
  const photo = crew.getByAltText("Photo de fin de chantier");
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await inst.reload();
  await inst.getByRole("button", { name: "Réceptionner le chantier" }).click();
  await expect(inst.getByRole("button", { name: "Réceptionner le chantier" })).toHaveCount(0);
  await expect(inst.getByText("Chantier réceptionné par le donneur d'ordre.")).toBeVisible();
  await inst.screenshot({ path: "test-results/chantier-receptionne.png", fullPage: true });
});

test("a crew without the matching RGE cannot take an aided heat-pump job", async ({ page }) => {
  await login(page, "pose2@horszone.test");
  await page.goto("/chantiers");
  await page.getByRole("link", { name: /PAC air-eau · PAC 11 kW/ }).click();
  await expect(page.getByRole("button", { name: "Je prends ce chantier" })).toBeDisabled();
  await expect(page.getByText(/il faut un certificat RGE valide pour « PAC air-eau »/)).toBeVisible();
});

test("installers see available crews and can offer them a job directly", async ({ page }) => {
  await login(page, "installateur2@horszone.test");
  await page.goto("/chantiers?vue=equipes");
  await expect(page.getByText("Pose Express Atlantique").first()).toBeVisible();
  await page.screenshot({ path: "test-results/equipes-dispo.png", fullPage: true });
  await page.getByRole("link", { name: "Proposer un chantier" }).first().click();
  await expect(page.getByText("Proposition directe à Pose Express Atlantique")).toBeVisible();
});
