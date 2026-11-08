import type { CompanyType, DocumentType } from "./labels";

export type DocumentRule = {
  label: string;
  help: string;
  /** "issued": user gives the issue date, expiry is computed. "expires": user gives the expiry date. */
  dateMode: "issued" | "expires";
  /** Validity in months after the issue date (dateMode "issued"). */
  validityMonths?: number;
};

export const DOCUMENT_RULES: Record<DocumentType, DocumentRule> = {
  kbis: {
    label: "Extrait Kbis",
    help: "De moins de 3 mois. Gratuit sur monidenum.fr ou infogreffe.fr.",
    dateMode: "issued",
    validityMonths: 3,
  },
  urssaf: {
    label: "Attestation de vigilance URSSAF",
    help: "Valable 6 mois. À télécharger dans ton espace URSSAF.",
    dateMode: "issued",
    validityMonths: 6,
  },
  rc_pro: {
    label: "Assurance RC pro",
    help: "Attestation de l'année en cours, avec sa date de fin.",
    dateMode: "expires",
  },
  decennale: {
    label: "Assurance décennale",
    help: "Attestation en cours de validité, avec les activités couvertes.",
    dateMode: "expires",
  },
  rge: {
    label: "Certificat RGE",
    help: "QualiPV, QualiPAC, Qualibat… avec sa date de fin.",
    dateMode: "expires",
  },
};

export const RGE_QUALIFICATIONS = ["QualiPV", "QualiPAC", "QualiBois", "QualiSol", "Qualibat RGE", "Qualifelec RGE", "Autre"];

export function requiredDocumentTypes(type: CompanyType): DocumentType[] {
  return type === "installateur" || type === "equipe_pose"
    ? ["kbis", "urssaf", "rc_pro", "decennale", "rge"]
    : ["kbis", "urssaf", "rc_pro"];
}

/** Adds months to an ISO date (YYYY-MM-DD), clamping to the end of month. */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Computes the expiry date stored for a document, from the date the user typed. */
export function computeExpiry(type: DocumentType, date: string): string {
  const rule = DOCUMENT_RULES[type];
  return rule.dateMode === "issued" ? addMonths(date, rule.validityMonths!) : date;
}

/** Days between today and the expiry date (negative when expired). */
export function daysUntil(isoDate: string, today: Date = new Date()): number {
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = isoDate.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - t) / 86_400_000);
}
