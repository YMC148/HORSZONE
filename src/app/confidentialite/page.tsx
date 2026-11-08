import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Confidentialité" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité">
      <h2>Responsable de traitement</h2>
      <p>[Société éditrice, adresse, contact : à compléter.] [Rôle exact vis-à-vis des données des particuliers : à valider.]</p>

      <h2>Données des professionnels</h2>
      <p>
        Identité, e-mail, téléphone, entreprise (SIREN, activité, départements), justificatifs, messages échangés, annonces publiées et
        prises, notifications. Finalité : fonctionnement de la plateforme et vérification des entreprises. [Base légale à valider.]
      </p>

      <h2>Données des particuliers (clients des rendez-vous)</h2>
      <p>
        Nom, téléphone, adresse et éventuellement e-mail, saisis par le professionnel qui publie le rendez-vous. Ces données sont
        chiffrées, visibles uniquement par ce professionnel et par celui qui prend le rendez-vous, et supprimées automatiquement 90 jours
        après la date du rendez-vous. L&apos;origine du rendez-vous et la preuve du consentement du client sont conservées.
      </p>

      <h2>Hébergement</h2>
      <p>Données hébergées dans l&apos;Union européenne. [Prestataires : à compléter lors de la mise en ligne.]</p>

      <h2>Durées de conservation</h2>
      <p>Coordonnées des particuliers : 90 jours après le rendez-vous. [Autres durées : à compléter.]</p>

      <h2>Tes droits</h2>
      <p>
        Tu peux télécharger tes données et supprimer ton compte à tout moment depuis « Mon compte » &gt; « Mes données personnelles ».
        Pour toute autre demande (rectification, opposition…) : [adresse de contact à compléter]. Tu peux saisir la CNIL.
      </p>
    </LegalPage>
  );
}
