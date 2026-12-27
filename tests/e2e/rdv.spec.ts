import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("a régie publishes a RDV; a pro sees it live, takes it, gets the contacts and chats", async ({ browser }) => {
  const city = `Martigues ${Date.now() % 10000}`;

  // The taker (commercial, verified, departments 13/83/84) keeps the feed open.
  const taker = await (await browser.newContext()).newPage();
  await login(taker, "commercial@horszone.test");
  await taker.goto("/rdv");
  await expect(taker.getByRole("heading", { name: "RDV hors zone" })).toBeVisible();

  // The publisher fills the form.
  const pub = await (await browser.newContext()).newPage();
  await login(pub, "regie@horszone.test");
  await pub.goto("/publier");

  // Origin and consent channel are pre-filled from the last RDV; clearing the origin is refused clearly.
  await expect(pub.getByLabel("D'où vient ce RDV ?")).not.toHaveValue("");
  await pub.getByLabel("D'où vient ce RDV ?").selectOption("");
  await pub.getByLabel("Code postal").fill("13500");
  await pub.getByLabel("Ville").fill(city);
  await pub.getByText("Photovoltaïque").click();
  await pub.getByLabel("Nom").fill("Mme Test Client");
  await pub.getByLabel("Téléphone").fill("06 11 22 33 44");
  await pub.getByLabel("Adresse du RDV").fill("5 quai Brescon, 13500 Martigues");
  await pub.getByRole("button", { name: "Publier le RDV" }).click();
  await expect(pub.getByText("L'origine du RDV est obligatoire.")).toBeVisible();
  await expect(pub.getByText("Le client doit avoir accepté d'être recontacté par un autre professionnel.")).toBeVisible();
  // What was typed is kept.
  await expect(pub.getByLabel("Ville")).toHaveValue(city);
  await expect(pub.getByLabel("Département")).toHaveValue("13");

  await pub.getByLabel("D'où vient ce RDV ?").selectOption("rappel_client");
  await pub.getByLabel("Comment a-t-il donné son accord ?").selectOption("telephone_entrant");
  await pub.getByRole("checkbox", { name: /recontacté par un autre professionnel/ }).check();
  await pub.getByText("Plus de détails").click();
  await pub.getByLabel("Commission proposée (visible par tous)").fill("300 € si signé");
  await pub.screenshot({ path: "test-results/publier.png", fullPage: true });
  await pub.getByRole("button", { name: "Publier le RDV" }).click();
  await expect(pub.getByText("RDV publié !")).toBeVisible();
  await expect(pub.getByText("Mme Test Client")).toBeVisible(); // publisher sees own contacts

  // The RDV appears on the taker's feed without reloading.
  const card = taker.getByRole("link", { name: new RegExp(city) });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await taker.screenshot({ path: "test-results/fil-rdv.png", fullPage: true });
  await card.click();

  // Contacts hidden before the claim.
  await expect(taker.getByText("s'affichent dès que tu prends le RDV")).toBeVisible();
  await expect(taker.getByText("Mme Test Client")).toHaveCount(0);

  await taker.getByRole("button", { name: "Je prends ce RDV" }).click();
  await expect(taker.getByText("Ce RDV est à toi.")).toBeVisible();
  await expect(taker.getByText("Mme Test Client")).toBeVisible();
  await expect(taker.getByRole("link", { name: /Appeler/ })).toHaveAttribute("href", "tel:0611223344");
  await expect(taker.getByText(/a pris ce RDV/)).toBeVisible();

  // Chat in real time.
  await taker.getByLabel("Ton message").fill("Bonjour, OK pour 300 € si signé.");
  await taker.getByRole("button", { name: "Envoyer" }).click();
  await pub.reload();
  await expect(pub.getByText("Bonjour, OK pour 300 € si signé.")).toBeVisible();
  await pub.getByLabel("Ton message").fill("Parfait, bon RDV !");
  await pub.getByRole("button", { name: "Envoyer" }).click();
  await expect(taker.getByText("Parfait, bon RDV !")).toBeVisible({ timeout: 15_000 });
  await taker.screenshot({ path: "test-results/rdv-pris.png", fullPage: true });

  // It is listed in "Mes RDV".
  await taker.goto("/rdv/mes");
  await expect(taker.getByRole("link", { name: new RegExp(city) })).toBeVisible();
});

test("a company not yet verified sees RDV but cannot take them", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await login(page, "installateur@horszone.test");
  await page.goto("/rdv?dep=tous");
  await page.getByRole("link", { name: /Villeurbanne/ }).click();
  await expect(page.getByRole("button", { name: "Je prends" })).toBeDisabled();
  await expect(page.getByText("Ton entreprise doit être vérifiée")).toBeVisible();
});
