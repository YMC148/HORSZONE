import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("the publisher sees a notification when a pro takes their RDV", async ({ browser }) => {
  const pub = await (await browser.newContext()).newPage();
  await login(pub, "commercial@horszone.test");
  await pub.goto("/notifications");
  const markRead = pub.getByRole("button", { name: "Tout marquer comme lu" });
  if (await markRead.count()) await markRead.click();
  await expect(pub.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();

  // The régie (verified) takes one of the commercial's seeded RDV (Grenoble, 38).
  const taker = await (await browser.newContext()).newPage();
  await login(taker, "regie@horszone.test");
  await taker.goto("/rdv?dep=38");
  await taker.getByRole("link", { name: /Grenoble/ }).first().click();
  await taker.getByRole("button", { name: "Je prends ce RDV" }).click();
  await expect(taker.getByText("Ce RDV est à toi.")).toBeVisible();

  // Bell updates live, then the notification links to the RDV.
  await expect(pub.getByRole("link", { name: /Notifications, \d+ non lues/ })).toBeVisible({ timeout: 15_000 });
  await pub.goto("/notifications");
  await expect(pub.getByText("Ton RDV a été pris").first()).toBeVisible();
  await pub.screenshot({ path: "test-results/notifications.png", fullPage: true });
  await pub.getByText("Ton RDV a été pris").first().click();
  await expect(pub).toHaveURL(/\/rdv\//);

  // Notification settings are on "Mon compte".
  await pub.goto("/compte");
  await expect(pub.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await expect(pub.getByRole("checkbox", { name: /nouveaux RDV et chantiers/ })).toBeChecked();
});
