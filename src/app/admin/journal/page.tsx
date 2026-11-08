import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Journal · Admin" };

const ACTIONS: Record<string, string> = {
  "company.status": "Statut d'entreprise",
  "document.approve": "Document validé",
  "document.reject": "Document refusé",
  "setting.update": "Réglage modifié",
  "report.resolve": "Signalement traité",
};

export default async function AuditPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200);
  const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: actors } = actorIds.length
    ? await supabase.from("profiles").select("id, email").in("id", actorIds)
    : { data: [] };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Toutes les actions admin, les plus récentes en premier.">Journal</PageTitle>
      {!data?.length ? <EmptyState title="Aucune action pour l'instant." /> : null}
      <ul className="flex flex-col gap-2">
        {(data ?? []).map((r) => (
          <li key={r.id}>
            <Card>
              <p className="font-semibold">{ACTIONS[r.action] ?? r.action}</p>
              <p className="text-sm text-muted">
                {new Date(r.created_at).toLocaleString("fr-FR")} · {actors?.find((a) => a.id === r.actor_id)?.email ?? "système"} ·{" "}
                {r.target_type} {r.target_id?.slice(0, 8)}
              </p>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-muted">{JSON.stringify(r.details)}</pre>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
