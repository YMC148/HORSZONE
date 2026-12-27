import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { Button, Card, PageTitle } from "@/components/ui";
import { utcToParisParts, nowMs } from "@/lib/domain/time";
import { PublishForm } from "./publish-form";
import { JobForm } from "./job-form";
import { AvailabilityForm } from "./availability";
import { deleteAvailabilityAction } from "../chantiers/actions";
import { formatDay } from "@/components/job-card";

export const metadata: Metadata = { title: "Publier" };

export default async function PublishPage({ searchParams }: PageProps<"/publier">) {
  const viewer = await requireMember();
  const { equipe } = await searchParams;
  const now = nowMs();
  const day = (n: number) => utcToParisParts(new Date(now + n * 86_400_000)).date;
  const defaultDepartment = viewer.profile?.last_department ?? viewer.departments[0] ?? "";
  const type = viewer.company.type;

  if (type === "regie" || type === "commercial") {
    // Pre-fill origin and consent channel with the company's last RDV: they rarely change.
    const supabase = await createClient();
    const { data: last } = await supabase
      .from("appointments")
      .select("origin, consent_channel")
      .eq("company_id", viewer.company.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return (
      <div className="flex flex-col gap-4">
        <PageTitle sub="Les coordonnées du client restent cachées : seul le pro qui prend le RDV les verra.">Publier un RDV</PageTitle>
        <PublishForm
          defaults={{
            date: day(1), time: "10:00", department: defaultDepartment, consentDate: day(0),
            origin: last?.origin ?? "", consentChannel: last?.consent_channel ?? "",
          }}
          maxDate={day(89)}
        />
      </div>
    );
  }

  if (type === "installateur") {
    let proposedTo: { id: string; name: string } | null = null;
    if (typeof equipe === "string") {
      const supabase = await createClient();
      const { data } = await supabase.from("companies").select("id, name, type, status").eq("id", equipe).maybeSingle();
      if (data?.type === "equipe_pose" && data.status === "verified") proposedTo = { id: data.id, name: data.name };
    }
    return (
      <div className="flex flex-col gap-4">
        <PageTitle sub="Sous-traitance au forfait à une équipe de pose vérifiée.">Publier un chantier</PageTitle>
        <JobForm defaults={{ dateFrom: day(7), dateTo: day(14), department: defaultDepartment, minDate: day(0) }} proposedTo={proposedTo} />
      </div>
    );
  }

  // Crew: publish availability.
  const supabase = await createClient();
  const { data: slots } = await supabase
    .from("crew_availability")
    .select("id, department, date_from, date_to, note")
    .eq("company_id", viewer.company.id)
    .gte("date_to", day(0))
    .order("date_from");

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Les installateurs voient tes créneaux et peuvent te proposer un chantier directement.">Mes disponibilités</PageTitle>
      <AvailabilityForm defaults={{ department: defaultDepartment, dateFrom: day(1), dateTo: day(5), minDate: day(0) }} />
      {slots?.length ? (
        <ul className="flex flex-col gap-2">
          {slots.map((s) => (
            <li key={s.id}>
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{s.department} · du {formatDay(s.date_from)} au {formatDay(s.date_to)}</p>
                  {s.note ? <p className="text-sm text-muted">{s.note}</p> : null}
                </div>
                <form action={deleteAvailabilityAction}>
                  <input type="hidden" name="id" value={s.id} />
                  <Button type="submit" variant="ghost">Retirer</Button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      ) : null}
      <Link href="/compte/profil-equipe" className="text-brand underline">Compléter mon profil d&apos;équipe (poseurs, véhicules, photos) →</Link>
    </div>
  );
}
