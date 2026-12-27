export const SUBSCRIPTION_STATUS: Record<string, { label: string; tone: "ok" | "wait" | "bad" | "neutral" }> = {
  active: { label: "Actif", tone: "ok" },
  trialing: { label: "Essai gratuit", tone: "ok" },
  past_due: { label: "Paiement en retard", tone: "wait" },
  incomplete: { label: "Paiement en cours", tone: "wait" },
  incomplete_expired: { label: "Paiement abandonné", tone: "bad" },
  unpaid: { label: "Impayé", tone: "bad" },
  canceled: { label: "Résilié", tone: "neutral" },
  paused: { label: "En pause", tone: "neutral" },
};

export const INVOICE_STATUS: Record<string, string> = {
  paid: "Payée",
  open: "À payer",
  draft: "Brouillon",
  void: "Annulée",
  uncollectible: "Impayée",
};

export function formatEuros(cents: number | null | undefined): string {
  return ((cents ?? 0) / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
}
