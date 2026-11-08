import type { Metadata } from "next";
import { EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Publier" };

export default function PublishPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Publier</PageTitle>
      <EmptyState title="La publication de RDV arrive à la prochaine étape.">
        Tu pourras publier un RDV hors zone en moins de 30 secondes.
      </EmptyState>
    </div>
  );
}
