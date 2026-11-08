import type { Database } from "@/lib/supabase/database.types";

export type CompanyType = Database["public"]["Enums"]["company_type"];
export type CompanyStatus = Database["public"]["Enums"]["company_status"];
export type Product = Database["public"]["Enums"]["product"];
export type DocumentType = Database["public"]["Enums"]["document_type"];
export type DocumentStatus = Database["public"]["Enums"]["document_status"];

export const COMPANY_TYPES: Record<CompanyType, { label: string; help: string }> = {
  regie: { label: "Régie / call center", help: "Tu publies et tu prends des RDV." },
  commercial: { label: "Commercial indépendant", help: "Tu publies et tu prends des RDV." },
  installateur: { label: "Installateur", help: "Tu prends des RDV, tu publies et prends des chantiers." },
  equipe_pose: { label: "Équipe de pose", help: "Tu prends des chantiers en sous-traitance au forfait." },
};

export const COMPANY_STATUS: Record<CompanyStatus, { label: string; tone: "ok" | "wait" | "bad" }> = {
  pending: { label: "En cours de vérification", tone: "wait" },
  verified: { label: "Vérifiée", tone: "ok" },
  rejected: { label: "Refusée", tone: "bad" },
  suspended: { label: "Suspendue", tone: "bad" },
  struck_off: { label: "Radiée", tone: "bad" },
};

export const PRODUCTS: Record<Product, string> = {
  pv: "Photovoltaïque",
  pac: "Pompe à chaleur",
  batterie: "Batterie",
  autre: "Autre",
};

export const DOCUMENT_STATUS: Record<DocumentStatus, string> = {
  pending: "En attente de contrôle",
  approved: "Validé",
  rejected: "Refusé",
};

export type HousingType = Database["public"]["Enums"]["housing_type"];
export type IncomeBracket = Database["public"]["Enums"]["income_bracket"];
export type AppointmentOrigin = Database["public"]["Enums"]["appointment_origin"];
export type ConsentChannel = Database["public"]["Enums"]["consent_channel"];
export type AppointmentStatus = Database["public"]["Enums"]["appointment_status"];
export type AppointmentOutcome = Database["public"]["Enums"]["appointment_outcome"];
export type ReportKind = Database["public"]["Enums"]["report_kind"];

export const HOUSING: Record<HousingType, string> = { maison: "Maison", appartement: "Appartement", autre: "Autre" };

export const INCOME: Record<IncomeBracket, string> = {
  tres_modeste: "Très modeste (bleu)",
  modeste: "Modeste (jaune)",
  intermediaire: "Intermédiaire (violet)",
  superieur: "Supérieur (rose)",
  inconnu: "Non renseigné",
};

export const ORIGINS: Record<AppointmentOrigin, string> = {
  formulaire_web: "Formulaire web rempli par le client",
  recommandation: "Recommandation",
  salon: "Salon / foire",
  rappel_client: "Rappel demandé par le client",
  autre: "Autre (à préciser)",
};

export const CONSENT_CHANNELS: Record<ConsentChannel, string> = {
  formulaire_web: "Case cochée sur un formulaire web",
  telephone_entrant: "Au téléphone, appel du client",
  en_personne: "En personne",
  email: "Par e-mail",
  autre: "Autre",
};

export const APPOINTMENT_STATUS: Record<AppointmentStatus, { label: string; tone: "ok" | "wait" | "bad" | "neutral" }> = {
  open: { label: "Disponible", tone: "ok" },
  claimed: { label: "Pris", tone: "wait" },
  cancelled: { label: "Annulé", tone: "neutral" },
  expired: { label: "Expiré", tone: "neutral" },
  done: { label: "Terminé", tone: "neutral" },
};

export const OUTCOMES: Record<AppointmentOutcome, string> = {
  honore: "Honoré",
  signe: "Signé",
  client_absent: "Client absent",
  fausses_infos: "Fausses informations",
};

export const REPORT_KINDS: Record<ReportKind, string> = {
  client_absent: "Client absent",
  fausses_infos: "Fausses informations",
  rdv_non_honore: "RDV non honoré par le preneur",
  comportement: "Comportement",
  autre: "Autre",
};

/** Company types allowed to publish / take appointments. */
export const CAN_PUBLISH_RDV: CompanyType[] = ["regie", "commercial"];
export const CAN_TAKE_RDV: CompanyType[] = ["regie", "commercial", "installateur"];

export type JobType = Database["public"]["Enums"]["job_type"];
export type JobStatus = Database["public"]["Enums"]["job_status"];
export type BuildingType = Database["public"]["Enums"]["building_type"];

export const JOB_TYPES: Record<JobType, string> = {
  pv: "Photovoltaïque",
  pac_air_eau: "PAC air-eau",
  pac_air_air: "PAC air-air",
  batterie: "Batterie",
  autre: "Autre",
};

export const JOB_STATUS: Record<JobStatus, { label: string; tone: "ok" | "wait" | "bad" | "neutral" }> = {
  open: { label: "Disponible", tone: "ok" },
  claimed: { label: "Planifié", tone: "wait" },
  in_progress: { label: "En cours", tone: "wait" },
  finished: { label: "Terminé", tone: "ok" },
  accepted: { label: "Réceptionné", tone: "neutral" },
  cancelled: { label: "Annulé", tone: "neutral" },
  expired: { label: "Expiré", tone: "neutral" },
};

export const AIDS: Record<string, string> = { maprimerenov: "MaPrimeRénov'", cee: "CEE", eco_ptz: "Éco-PTZ" };

export const BUILDINGS: Record<BuildingType, string> = { maison_individuelle: "Maison individuelle", autre: "Autre bâtiment" };

export const RANKS: Record<string, string> = {
  "0": "Je suis titulaire du contrat client (rang 0)",
  "1": "Je suis déjà sous-traitant (rang 1)",
  "2": "Je suis sous-traitant d'un sous-traitant (rang 2)",
};

export function formatEuros(n: number): string {
  return n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
}
