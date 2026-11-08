/** Grants admin rights to an existing account:  npm run make-admin -- someone@example.com */
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- email@example.com");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});
const { data, error } = await db.from("profiles").update({ is_admin: true }).eq("email", email).select("id");
if (error || !data?.length) {
  console.error("No account with this e-mail. The person must log in once first.");
  process.exit(1);
}
console.log(`${email} is now admin.`);
