import type { Viewer } from "@/lib/session";
import { DOCUMENT_RULES } from "@/lib/domain/documents";
import { Banner, ButtonLink } from "@/components/ui";

/** Explains, in one banner, why the company can or cannot take RDV yet. */
export function ClaimStatus({ viewer }: { viewer: Viewer }) {
  const c = viewer.company;
  if (!c || viewer.canClaim) return null;

  if (c.status === "rejected" || c.status === "suspended" || c.status === "struck_off") {
    const title =
      c.status === "rejected" ? "Ton inscription a été refusée" : c.status === "suspended" ? "Ton compte est suspendu" : "Ton compte a été radié";
    return (
      <Banner tone="bad" title={title}>
        {c.status_reason ? <p>Motif : {c.status_reason}</p> : null}
        <p>Tu peux consulter les annonces mais pas en prendre. Pour toute question, réponds à l&apos;e-mail de Hors Zone.</p>
      </Banner>
    );
  }

  if (viewer.documentsToSend.length > 0) {
    const names = viewer.documentsToSend.map((t) => DOCUMENT_RULES[t].label).join(", ");
    return (
      <Banner
        tone="wait"
        title={c.status === "verified" ? "Un justificatif manque ou a expiré" : "Ajoute tes justificatifs"}
        action={<ButtonLink href="/compte#justificatifs" variant="secondary">Voir mes justificatifs</ButtonLink>}
      >
        Pour prendre des RDV, il nous faut un document valide pour : {names}.
      </Banner>
    );
  }

  if (c.status === "verified" && !viewer.hasAccess) {
    return (
      <Banner
        tone="wait"
        title="Abonnement nécessaire"
        action={<ButtonLink href="/compte/abonnement">Voir l&apos;abonnement</ButtonLink>}
      >
        Ton entreprise est vérifiée. Pour prendre des RDV et des chantiers, il faut un abonnement actif.
      </Banner>
    );
  }

  return (
    <Banner tone="wait" title="Vérification en cours">
      Merci, on a tout reçu. On contrôle ton entreprise sous 24 h ouvrées. Tu peux déjà consulter les annonces ; tu pourras en
      prendre dès la validation.
    </Banner>
  );
}
