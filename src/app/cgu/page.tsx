import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "CGU" };

export default function TermsPage() {
  return (
    <LegalPage title="Conditions générales d'utilisation">
      <p>Version : 2026-11-provisoire. [Date d&apos;entrée en vigueur à compléter.]</p>

      <h2>1. Objet</h2>
      <p>
        Hors Zone est une plateforme de mise en relation entre professionnels de la rénovation énergétique (régies, commerciaux,
        installateurs, équipes de pose). Elle permet de se transmettre des rendez-vous clients et de confier des chantiers en
        sous-traitance au forfait. Hors Zone n&apos;est jamais partie aux accords conclus entre professionnels, ne facture aucune
        prestation de pose et ne perçoit aucune commission sur ces accords.
      </p>

      <h2>2. Accès et vérification</h2>
      <p>
        L&apos;accès est réservé aux entreprises immatriculées. Chaque entreprise fournit un extrait Kbis de moins de 3 mois, une
        attestation de vigilance URSSAF, une attestation d&apos;assurance RC professionnelle et, pour les installateurs et équipes de
        pose, une attestation d&apos;assurance décennale et un certificat RGE. Une entreprise non vérifiée, ou dont un justificatif a
        expiré, peut consulter les annonces mais ne peut pas en prendre.
      </p>

      <h2>3. Rendez-vous</h2>
      <p>
        Le professionnel qui publie un rendez-vous garantit que le client en est à l&apos;origine (formulaire, recommandation, salon,
        demande de rappel…) et qu&apos;il a accepté d&apos;être recontacté par un autre professionnel. Le démarchage téléphonique, par
        SMS, par e-mail ou sur les réseaux sociaux est interdit dans le secteur de la rénovation énergétique ; tout rendez-vous issu
        d&apos;un démarchage est interdit sur la plateforme. L&apos;origine et la preuve du consentement sont conservées.
      </p>
      <p>
        Le professionnel qui prend un rendez-vous s&apos;engage à l&apos;honorer. Un rendez-vous peut être déplacé d&apos;un commun accord
        ou rendu avant son heure. Un rendez-vous non honoré peut entraîner, après examen par Hors Zone, la suspension ou la radiation
        du compte.
      </p>

      <h2>4. Chantiers en sous-traitance au forfait</h2>
      <p>
        L&apos;entreprise qui prend un chantier le réalise en tant que sous-traitant, au forfait, avec ses propres moyens : elle dirige
        et encadre seule ses poseurs. La plateforme sert uniquement à confier des chantiers au forfait. Sur un chantier
        financé par une aide publique, seules les entreprises titulaires d&apos;un RGE valide pour le type de pose peuvent le prendre,
        et la chaîne de sous-traitance est limitée conformément à la loi. Le donneur d&apos;ordre informe son client de la
        sous-traitance avant la signature.
      </p>

      <h2>5. Prix</h2>
      <p>
        Pendant la période de lancement, l&apos;utilisation est gratuite. [Conditions d&apos;un futur abonnement : prix, durée,
        résiliation, à compléter avant sa mise en place.]
      </p>

      <h2>6. Sanctions</h2>
      <p>
        En cas de manquement (rendez-vous non honoré, fausses informations, justificatif frauduleux, comportement inapproprié), Hors
        Zone peut, après examen des éléments, adresser un avertissement, suspendre ou radier le compte. [Procédure contradictoire et
        voies de recours à compléter.]
      </p>

      <h2>7. Responsabilité</h2>
      <p>[À compléter.]</p>

      <h2>8. Données personnelles</h2>
      <p>Voir la politique de confidentialité.</p>

      <h2>9. Droit applicable</h2>
      <p>[À compléter.]</p>
    </LegalPage>
  );
}
