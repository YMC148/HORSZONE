import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "CGU" };

export default function TermsPage() {
  return (
    <LegalPage title="Conditions générales d'utilisation">
      <p>Version : 2026-11-provisoire.</p>
      <h2>1. Objet</h2>
      <p>
        Hors Zone met en relation des professionnels de la rénovation énergétique (régies, commerciaux, installateurs, équipes de
        pose) pour se transmettre des rendez-vous clients et des chantiers en sous-traitance au forfait. Hors Zone n&apos;est
        jamais partie aux accords conclus entre professionnels.
      </p>
      <h2>2. Accès et vérification</h2>
      <p>
        L&apos;accès est réservé aux entreprises immatriculées. Chaque entreprise fournit ses justificatifs (Kbis, attestation
        URSSAF, assurances, RGE le cas échéant). Une entreprise non vérifiée peut consulter les annonces sans pouvoir en prendre.
      </p>
      <h2>3. Engagements des utilisateurs</h2>
      <p>
        [À compléter : origine licite des RDV, consentement du client, interdiction du démarchage téléphonique, honorer les RDV
        pris, sanctions en cas de RDV non honoré (suspension, radiation), information du client en cas de sous-traitance.]
      </p>
      <h2>4. Abonnement</h2>
      <p>[À compléter : prix, durée, résiliation, période de lancement gratuite.]</p>
      <h2>5. Responsabilité</h2>
      <p>[À compléter.]</p>
      <h2>6. Données personnelles</h2>
      <p>Voir la politique de confidentialité.</p>
    </LegalPage>
  );
}
