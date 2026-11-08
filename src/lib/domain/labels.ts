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
