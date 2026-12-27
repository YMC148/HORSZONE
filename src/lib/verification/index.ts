import { lookupSiren } from "./siren-lookup";

/**
 * Automatic company checks. They only *suggest* a result to the admin; the final decision stays manual.
 *  - SIREN: API Recherche d'entreprises (live, see siren-lookup.ts).
 *  - RGE: annuaire France Rénov' / ADEME open data — not wired yet (manual check of the certificate).
 */
export type VerificationHint = { ok: boolean; source: string; details: string };

export async function checkSiren(siren: string): Promise<VerificationHint> {
  const info = await lookupSiren(siren);
  if (!info) return { ok: false, source: "annuaire", details: "Annuaire injoignable : vérifie à la main." };
  if (!info.found) return { ok: false, source: "annuaire", details: "SIREN introuvable dans l'annuaire des entreprises." };
  const parts = [info.name, info.naf ? `NAF ${info.naf}` : null, info.address].filter(Boolean).join(" · ");
  if (!info.active) return { ok: false, source: "annuaire", details: `Entreprise fermée — ${parts}` };
  if (info.relevantActivity === false) return { ok: false, source: "annuaire", details: `Activité à vérifier — ${parts}` };
  return { ok: true, source: "annuaire", details: `Entreprise active — ${parts}` };
}
