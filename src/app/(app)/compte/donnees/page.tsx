import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/session";
import { Card, PageTitle } from "@/components/ui";
import { DeleteAccountForm } from "./delete-form";

export const metadata: Metadata = { title: "Mes données" };

export default async function MyDataPage() {
  const viewer = await requireMember();
  const owner = viewer.role === "owner";
  return (
    <div className="flex flex-col gap-5">
      <Link href="/compte" className="text-muted underline">← Mon compte</Link>
      <PageTitle>Mes données personnelles</PageTitle>
      <Card className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">Télécharger mes données</h2>
        <p className="text-muted">Un fichier avec ton profil, ton entreprise, tes RDV publiés et pris, tes messages et tes notifications.</p>
        {/* Plain link: the route returns a file download. */}
        <a href="/api/mes-donnees" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-surface-2 px-5" download>
          Télécharger (fichier JSON)
        </a>
      </Card>
      <Card className="flex flex-col gap-3 border-danger/50">
        <h2 className="text-lg font-bold">Supprimer mon compte</h2>
        <p className="text-muted">
          {owner
            ? "Si d'autres membres restent dans l'entreprise, le plus ancien devient responsable. Si tu es seul, l'entreprise est fermée et ses annonces en cours sont annulées."
            : "Ton accès est supprimé ; l'entreprise continue avec les autres membres."}{" "}
          Les preuves de consentement des RDV et l&apos;historique des signalements sont conservés sans ton nom, comme la loi le demande.
        </p>
        <DeleteAccountForm />
      </Card>
    </div>
  );
}
