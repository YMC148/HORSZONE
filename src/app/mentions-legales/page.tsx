import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Mentions légales" };

export default function LegalNoticePage() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur</h2>
      <p>[Raison sociale, forme, capital, SIREN, adresse du siège, directeur de la publication : à compléter.]</p>
      <h2>Hébergement</h2>
      <p>[Hébergeur de l&apos;application et de la base de données : à compléter lors de la mise en ligne.]</p>
      <h2>Contact</h2>
      <p>[E-mail de contact : à compléter.]</p>
    </LegalPage>
  );
}
