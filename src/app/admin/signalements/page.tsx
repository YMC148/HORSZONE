import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { JOB_TYPES, REPORT_KINDS } from "@/lib/domain/labels";
import { formatSlot } from "@/lib/domain/time";
import { Badge, Button, Card, EmptyState, PageTitle, inputClass } from "@/components/ui";
import { resolveReportAction } from "../actions";
import { Flash } from "../flash";

export const metadata: Metadata = { title: "Signalements · Admin" };

export default async function ReportsPage({ searchParams }: PageProps<"/admin/signalements">) {
  const sp = await searchParams;
  const showAll = sp.tout === "1";
  const supabase = await createClient();
  let q = supabase
    .from("reports")
    .select("*, appointment:appointments(id, starts_at, city, department, status, outcome), job:jobs(id, job_type, city, department, date_from, status), reporter:companies!reports_reporter_company_fkey(id, name), against:companies!reports_against_company_fkey(id, name, status)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (!showAll) q = q.eq("status", "open");
  const { data: reports } = await q;

  const apptIds = [...new Set((reports ?? []).map((r) => r.appointment_id).filter(Boolean))] as string[];
  const jobIds = [...new Set((reports ?? []).map((r) => r.job_id).filter(Boolean))] as string[];
  const select = "appointment_id, job_id, body, is_system, sender_company, created_at";
  const [apptMsgs, jobMsgs] = await Promise.all([
    apptIds.length ? supabase.from("messages").select(select).in("appointment_id", apptIds).order("id") : Promise.resolve({ data: [] }),
    jobIds.length ? supabase.from("messages").select(select).in("job_id", jobIds).order("id") : Promise.resolve({ data: [] }),
  ]);
  const messages = [...(apptMsgs.data ?? []), ...(jobMsgs.data ?? [])];

  // Past reports against the same company help decide.
  const againstIds = [...new Set((reports ?? []).map((r) => r.against_company))];
  const { data: history } = againstIds.length
    ? await supabase.from("reports").select("against_company, status").in("against_company", againstIds)
    : { data: [] };

  return (
    <div className="flex flex-col gap-4">
      <Flash searchParams={searchParams} />
      <PageTitle sub="Rien n'est sanctionné sans ta décision.">Signalements</PageTitle>
      <Link href={showAll ? "/admin/signalements" : "/admin/signalements?tout=1"} className="text-brand underline">
        {showAll ? "Voir seulement ceux à traiter" : "Voir aussi ceux déjà traités"}
      </Link>
      {!reports?.length ? <EmptyState title="Aucun signalement à traiter." /> : null}
      <ul className="flex flex-col gap-4">
        {(reports ?? []).map((r) => {
          const thread = messages.filter((m) => (r.appointment_id && m.appointment_id === r.appointment_id) || (r.job_id && m.job_id === r.job_id));
          const past = (history ?? []).filter((h) => h.against_company === r.against_company);
          return (
            <li key={r.id}>
              <Card className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">{REPORT_KINDS[r.kind]}</p>
                  <Badge tone={r.status === "open" ? "wait" : r.status === "sanctioned" ? "bad" : "neutral"}>
                    {r.status === "open" ? "À traiter" : r.status === "sanctioned" ? "Sanctionné" : "Classé"}
                  </Badge>
                </div>
                <p>
                  <span className="text-muted">De</span> {r.reporter?.name} <span className="text-muted">contre</span>{" "}
                  <Link className="underline" href={`/admin/entreprises/${r.against_company}`}>{r.against?.name}</Link>
                  <span className="text-muted"> · {past.length} signalement(s) au total, {past.filter((p) => p.status === "sanctioned").length} sanctionné(s)</span>
                </p>
                {r.appointment ? (
                  <p className="text-sm text-muted">RDV du {formatSlot(r.appointment.starts_at)} à {r.appointment.city} ({r.appointment.department})</p>
                ) : null}
                {r.job ? (
                  <p className="text-sm text-muted">Chantier {JOB_TYPES[r.job.job_type]} à {r.job.city} ({r.job.department}), à partir du {r.job.date_from}</p>
                ) : null}
                {r.details ? <p className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3">« {r.details} »</p> : null}
                {thread.length ? (
                  <details>
                    <summary className="cursor-pointer text-brand">Discussion ({thread.length} messages)</summary>
                    <ol className="mt-2 flex flex-col gap-1 text-sm">
                      {thread.map((m, i) => (
                        <li key={i} className={m.is_system ? "text-muted" : ""}>
                          <span className="text-muted">{new Date(m.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} · </span>
                          {m.is_system ? "" : m.sender_company === r.reporter_company ? `${r.reporter?.name} : ` : `${r.against?.name} : `}
                          {m.body}
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}
                {r.status === "open" ? (
                  <form action={resolveReportAction} className="flex flex-col gap-2 border-t border-line pt-3">
                    <input type="hidden" name="reportId" value={r.id} />
                    <label htmlFor={`note-${r.id}`} className="text-sm">Motif de ta décision (montré à l&apos;entreprise si sanction)</label>
                    <input id={`note-${r.id}`} name="note" className={inputClass} />
                    <label htmlFor={`sanction-${r.id}`} className="text-sm">Sanction</label>
                    <select id={`sanction-${r.id}`} name="sanction" className={inputClass} defaultValue="suspended">
                      <option value="none">Avertissement seulement</option>
                      <option value="suspended">Suspendre le compte</option>
                      <option value="struck_off">Radier le compte</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <Button type="submit" name="decision" value="sanctioned" variant="danger">Sanctionner</Button>
                      <Button type="submit" name="decision" value="dismissed" variant="secondary">Classer sans suite</Button>
                    </div>
                  </form>
                ) : (
                  <p className="text-sm text-muted">Décision : {r.decision_note}</p>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
