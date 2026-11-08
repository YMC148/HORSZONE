/**
 * Automatic company checks — extension point (V1 = manual review by the admin).
 *
 * Planned providers:
 *  - SIREN: API Recherche d'entreprises (https://recherche-entreprises.api.gouv.fr), free, no key.
 *  - RGE: annuaire France Rénov' / ADEME open data (liste des entreprises RGE).
 *
 * Implementations must only *suggest* a result to the admin; the final decision stays manual.
 */
export type VerificationHint = { ok: boolean; source: string; details: string };

export interface CompanyVerifier {
  checkSiren(siren: string): Promise<VerificationHint>;
  checkRge(siren: string): Promise<VerificationHint>;
}

export const manualVerifier: CompanyVerifier = {
  async checkSiren() {
    return { ok: false, source: "manual", details: "Vérification manuelle par l'admin." };
  },
  async checkRge() {
    return { ok: false, source: "manual", details: "Vérification manuelle par l'admin." };
  },
};
