import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { Button, EmptyState, PageTitle } from "@/components/ui";
import { markAllReadAction } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const viewer = await requireMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, title, body, url, read_at, created_at")
    .eq("user_id", viewer.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const unread = (data ?? []).some((n) => !n.read_at);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Notifications</PageTitle>
      {unread ? (
        <form action={markAllReadAction}>
          <Button variant="secondary" type="submit" className="w-full">Tout marquer comme lu</Button>
        </form>
      ) : null}
      {!data?.length ? (
        <EmptyState title="Aucune notification pour l'instant.">Active les alertes dans « Mon compte » pour être prévenu sur ton téléphone.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((n) => (
            <li key={n.id}>
              <Link href={n.url} className={`block rounded-2xl border p-4 ${n.read_at ? "border-line bg-surface" : "border-brand/60 bg-brand/10"}`}>
                <p className="font-semibold">{n.title}</p>
                {n.body ? <p className="text-muted">{n.body}</p> : null}
                <p className="mt-1 text-xs text-muted">{new Date(n.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
