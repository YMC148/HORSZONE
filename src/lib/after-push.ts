import "server-only";
import { after } from "next/server";
import { dispatchPendingPush } from "@/lib/push";
import { dispatchEmails } from "@/lib/email";

/** Sends pending push notifications and e-mails once the response has been sent (never blocks the user). */
export function schedulePush() {
  after(async () => {
    try {
      await dispatchPendingPush();
    } catch (e) {
      console.error("push dispatch failed", e);
    }
    try {
      await dispatchEmails();
    } catch (e) {
      console.error("email dispatch failed", e);
    }
  });
}
