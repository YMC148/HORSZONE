import "server-only";
import { after } from "next/server";
import { dispatchPendingPush } from "@/lib/push";

/** Sends pending push notifications once the response has been sent (never blocks the user). */
export function schedulePush() {
  after(async () => {
    try {
      await dispatchPendingPush();
    } catch (e) {
      console.error("push dispatch failed", e);
    }
  });
}
