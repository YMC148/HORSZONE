import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Confidentialité" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <h2>Données traitées</h2>
      <p>
        Professionnels : identité, e-mail, téléphone, entreprise, justificatifs. Particuliers (clients des RDV) : nom, téléphone,
        adresse, chiffrés et visibles uniquement par le professionnel qui publie le RDV et celui qui le prend.
      </p>
      <h2>Durées de conservation</h2>
      <p>Coordonnées des particuliers : supprimées automatiquement 90 jours après la date du RDV. [Autres durées à compléter.]</p>
      <h2>Hébergement</h2>
      <p>Données hébergées dans l&apos;Union européenne.</p>
      <h2>Tes droits</h2>
      <p>Accès, rectification, suppression, portabilité : [adresse de contact à compléter].</p>
      <p>[Responsable de traitement, base légale, sous-traitants : à compléter avec l&apos;avocat.]</p>
    </LegalPage>
  );
}
