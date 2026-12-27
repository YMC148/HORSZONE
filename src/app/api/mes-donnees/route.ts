import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * GDPR export: the logged-in user's personal data as JSON.
 * Read with the user's own rights (RLS). Client contact details of RDV are third-party data and not included.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Connecte-toi pour télécharger tes données." }, { status: 401 });
  const uid = auth.user.id;

  const [profile, membership, terms, notifications, messages, devices, published, claimed] = await Promise.all([
    supabase.from("profiles").select("email, full_name, phone, last_department, notify_new_listings, notify_email, created_at").eq("id", uid).maybeSingle(),
    supabase.from("company_members").select("role, created_at, company:companies(name, siren, type, status, products, phone, created_at)").eq("user_id", uid).maybeSingle(),
    supabase.from("terms_acceptances").select("terms_version, accepted_at").eq("user_id", uid),
    supabase.from("notifications").select("title, body, created_at, read_at").eq("user_id", uid).order("created_at"),
    supabase.from("messages").select("appointment_id, job_id, body, created_at").eq("sender_user", uid).order("created_at"),
    supabase.from("push_subscriptions").select("user_agent, created_at").eq("user_id", uid),
    supabase.from("appointments").select("id, starts_at, city, department, product, origin, consent_at, consent_channel, status, created_at").eq("created_by", uid),
    supabase.from("appointments").select("id, starts_at, city, department, product, status, claimed_at, outcome").eq("claimed_by_user", uid),
  ]);

  const body = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: auth.user.email, created_at: auth.user.created_at, last_sign_in_at: auth.user.last_sign_in_at },
    profile: profile.data,
    company: membership.data,
    terms_acceptances: terms.data ?? [],
    appointments_published: published.data ?? [],
    appointments_taken: claimed.data ?? [],
    messages_sent: messages.data ?? [],
    notifications: notifications.data ?? [],
    notification_devices: devices.data ?? [],
    note: "Les coordonnées des clients des RDV ne figurent pas dans cet export : ce sont des données de tiers.",
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="hors-zone-mes-donnees-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
