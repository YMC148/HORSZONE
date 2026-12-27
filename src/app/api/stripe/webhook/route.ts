import { NextResponse, type NextRequest } from "next/server";
import { after } from "next/server";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { applyStripeEvent } from "@/lib/billing/sync";
import { dispatchPendingPush } from "@/lib/push";

/** Stripe webhook: verifies the signature, then mirrors subscriptions and invoices into the database. */
export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "missing signature" }, { status: 400 });

  const payload = await request.text();
  let event;
  try {
    event = await getStripe().webhooks.constructEventAsync(payload, signature, secret);
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  try {
    const result = await applyStripeEvent(createAdminClient(), event);
    after(() => dispatchPendingPush(200).catch(() => undefined));
    return NextResponse.json({ received: true, ...result });
  } catch (error) {
    console.error("stripe webhook failed", event.type, event.id, error);
    // 500 makes Stripe retry the event later.
    return NextResponse.json({ error: "processing failed" }, { status: 500 });
  }
}
