import { NextResponse, type NextRequest } from "next/server";
import { dispatchPendingPush } from "@/lib/push";

/**
 * Sends notifications created by scheduled database jobs (e.g. document expiry alerts).
 * Called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await dispatchPendingPush(2000);
  return NextResponse.json(result);
}
