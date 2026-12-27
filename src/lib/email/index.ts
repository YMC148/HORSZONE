import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { dispatchPendingEmail, type Mail } from "./dispatch";

/** True when transactional e-mail is configured (Brevo API key + sender address). */
export function emailConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

/** Sends one e-mail through the Brevo transactional API. */
export async function sendWithBrevo(mail: Mail): Promise<boolean> {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: process.env.EMAIL_FROM, name: process.env.EMAIL_FROM_NAME ?? "Hors Zone" },
      to: [{ email: mail.to }],
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}

export async function dispatchEmails() {
  if (!emailConfigured()) return { sent: 0, deferred: 0, skipped: 0, configured: false };
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return { ...(await dispatchPendingEmail(createAdminClient(), sendWithBrevo, site)), configured: true };
}
