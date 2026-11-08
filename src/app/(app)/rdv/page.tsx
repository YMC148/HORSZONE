import type { Metadata } from "next";
import { requireMember } from "@/lib/session";
import { ClaimStatus } from "@/components/claim-status";
import { EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "RDV" };

export default async function AppointmentsPage() {
  const viewer = await requireMember();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub={`Tes départements : ${viewer.departments.join(", ") || "aucun"}`}>RDV hors zone</PageTitle>
      <ClaimStatus viewer={viewer} />
      <EmptyState title="Aucun RDV dans tes départements pour l'instant.">
        La bourse RDV ouvre très bientôt. Tu seras prévenu dès qu&apos;un RDV tombe chez toi.
      </EmptyState>
    </div>
  );
}
