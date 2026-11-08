"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { schedulePush } from "@/lib/after-push";

const schema = z.object({
  kind: z.enum(["appointment", "job"]),
  id: z.uuid(),
  body: z.string().trim().min(1).max(2000),
});

/** Sends a chat message (RLS checks the sender takes part in the RDV/job), then pushes it to the other side. */
export async function sendMessageAction(input: z.input<typeof schema>) {
  const viewer = await requireMember();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Message vide ou trop long." as const };
  const { kind, id, body } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("messages")
    .insert({
      ...(kind === "appointment" ? { appointment_id: id } : { job_id: id }),
      sender_user: viewer.userId,
      sender_company: viewer.company.id,
      body,
    })
    .select("id, body, created_at, is_system, sender_company")
    .single();
  if (error) return { error: "Message non envoyé. Vérifie ta connexion et réessaie." as const };
  schedulePush();
  return { message: data };
}
