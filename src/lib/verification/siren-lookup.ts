/**
 * SIREN lookup through the free public API "Recherche d'entreprises" (no key):
 * https://recherche-entreprises.api.gouv.fr/docs/
 * Result is only a hint: the admin keeps the final decision.
 */
export type SirenInfo = {
  found: boolean;
  name?: string;
  active?: boolean;
  naf?: string;
  address?: string;
  /** False when the main activity code looks unrelated to energy / building / sales. */
  relevantActivity?: boolean;
};

const API = "https://recherche-entreprises.api.gouv.fr/search";

// NAF divisions plausible for the network: building trades, energy, engineering, trade, marketing, call centres, consulting.
const RELEVANT_NAF_DIVISIONS = new Set(["27", "33", "35", "41", "42", "43", "46", "47", "70", "71", "73", "74", "82"]);

type ApiResult = {
  siren?: string;
  nom_complet?: string;
  nom_raison_sociale?: string;
  etat_administratif?: string;
  activite_principale?: string;
  siege?: { adresse?: string; etat_administratif?: string };
};

export function parseSirenResponse(json: unknown, siren: string): SirenInfo {
  const results = (json as { results?: ApiResult[] } | null)?.results ?? [];
  const hit = results.find((r) => r.siren === siren);
  if (!hit) return { found: false };
  const naf = hit.activite_principale ?? undefined;
  return {
    found: true,
    name: hit.nom_raison_sociale || hit.nom_complet || undefined,
    active: (hit.etat_administratif ?? "A") === "A",
    naf,
    address: hit.siege?.adresse ?? undefined,
    relevantActivity: naf ? RELEVANT_NAF_DIVISIONS.has(naf.slice(0, 2)) : undefined,
  };
}

/** Never throws: returns null when the API is unreachable or slow (the form keeps working). */
export async function lookupSiren(siren: string, fetchImpl: typeof fetch = fetch): Promise<SirenInfo | null> {
  if (!/^\d{9}$/.test(siren)) return { found: false };
  try {
    const res = await fetchImpl(`${API}?q=${siren}&page=1&per_page=1`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 86400 },
    } as RequestInit);
    if (!res.ok) return null;
    return parseSirenResponse(await res.json(), siren);
  } catch {
    return null;
  }
}
