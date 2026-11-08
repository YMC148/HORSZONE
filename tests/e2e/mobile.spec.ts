import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const PAGES = ["/rdv", "/rdv/mes", "/publier", "/chantiers", "/chantiers?vue=equipes", "/chantiers/mes", "/compte", "/compte/donnees", "/notifications", "/cgu"];

test("no page scrolls sideways on a 360 px screen; service worker installs", async ({ page }) => {
  await login(page, "installateur2@horszone.test");
  for (const path of PAGES) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
  await page.goto("/chantiers?dep=tous");
  const cards = page.locator("a[href^='/chantiers/']").filter({ hasText: "HT au forfait" });
  const href = (await cards.count()) ? await cards.first().getAttribute("href") : null;
  if (href) {
    await page.goto(href);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.goto("/rdv");
  await expect.poll(() => page.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration())), { timeout: 10_000 }).toBe(true);
});

test("admin pages fit a 360 px screen", async ({ page }) => {
  await login(page, "admin@horszone.test");
  for (const path of ["/admin", "/admin/entreprises", "/admin/signalements", "/admin/reglages", "/admin/journal"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
  }
});
