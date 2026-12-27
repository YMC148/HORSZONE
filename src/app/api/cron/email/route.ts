import { NextResponse, type NextRequest } from "next/server";
import { dispatchEmails } from "@/lib/email";

/**
 * Sends pending e-mail alerts (digests). Call every 10 minutes with `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron on a Pro plan, or a free external scheduler such as cron-job.org).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await dispatchEmails());
}
