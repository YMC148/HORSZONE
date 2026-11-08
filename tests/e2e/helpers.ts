import { expect, type Page } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324";

/** Reads the 6-digit login code sent to `email` from the local Mailpit inbox. */
export async function readLoginCode(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const json = (await res.json()) as { messages?: { ID: string }[] };
    const id = json.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json()) as { Text: string; HTML: string };
      const code = (msg.Text || msg.HTML).match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No login code received for ${email}`);
}

export async function login(page: Page, email: string) {
  // Drop old codes so we never read a stale one.
  await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`, { method: "DELETE" });
  await page.goto("/connexion");
  await page.getByLabel("Ton e-mail pro").fill(email);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  await expect(page.getByLabel("Code reçu par e-mail")).toBeVisible();
  const code = await readLoginCode(email);
  await page.getByLabel("Code reçu par e-mail").fill(code);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).not.toHaveURL(/\/connexion/, { timeout: 15_000 });
}

export function fakeSiren(): string {
  for (;;) {
    const base = `98${String(Math.floor(Math.random() * 1e6)).padStart(6, "0")}`;
    for (let c = 0; c < 10; c++) {
      const s = base + c;
      let sum = 0;
      for (let i = 0; i < 9; i++) {
        let d = Number(s[8 - i]);
        if (i % 2) { d *= 2; if (d > 9) d -= 9; }
        sum += d;
      }
      if (sum % 10 === 0) return s;
    }
  }
}
