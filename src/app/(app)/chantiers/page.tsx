import type { Metadata } from "next";
import { EmptyState, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Chantiers" };

export default function JobsPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Chantiers au forfait</PageTitle>
      <EmptyState title="Bientôt disponible">
        Ici, les installateurs publieront leurs chantiers de pose en sous-traitance au forfait, et les équipes de pose vérifiées
        pourront les prendre.
      </EmptyState>
    </div>
  );
}
