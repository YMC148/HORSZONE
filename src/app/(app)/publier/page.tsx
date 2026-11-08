import type { Metadata } from "next";
import { requireMember } from "@/lib/session";
import { EmptyState, PageTitle } from "@/components/ui";
import { utcToParisParts } from "@/lib/domain/time";
import { PublishForm } from "./publish-form";

export const metadata: Metadata = { title: "Publier un RDV" };

export default async function PublishPage() {
  const viewer = await requireMember();
  if (viewer.company.type !== "regie" && viewer.company.type !== "commercial") {
    return (
      <div className="flex flex-col gap-4">
        <PageTitle>Publier</PageTitle>
        <EmptyState title="La publication de chantiers arrive bientôt.">
          Les RDV sont publiés par les régies et les commerciaux. En tant qu&apos;
          {viewer.company.type === "installateur" ? "installateur" : "équipe de pose"}, tu pourras bientôt publier tes chantiers en
          sous-traitance au forfait.
        </EmptyState>
      </div>
    );
  }
  const now = new Date();
  const tomorrow = utcToParisParts(new Date(now.getTime() + 86_400_000)).date;
  const today = utcToParisParts(now).date;
  const defaultDepartment = viewer.profile?.last_department ?? viewer.departments[0] ?? "";

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Les coordonnées du client restent cachées : seul le pro qui prend le RDV les verra.">Publier un RDV</PageTitle>
      <PublishForm defaults={{ date: tomorrow, time: "10:00", department: defaultDepartment, consentDate: today }} maxDate={utcToParisParts(new Date(now.getTime() + 89 * 86_400_000)).date} />
    </div>
  );
}
