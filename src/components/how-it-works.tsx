import type { Viewer } from "@/lib/session";
import { Card } from "@/components/ui";

const STEPS = [
  { title: "On vérifie ton entreprise", body: "SIREN, Kbis, assurances, RGE. Sous 24 h ouvrées. Seuls les pros vérifiés peuvent prendre." },
  { title: "Tu prends un RDV ou un chantier", body: "Un seul clic, un seul preneur. Les coordonnées du client s'affichent aussitôt." },
  { title: "Vous vous arrangez dans la discussion", body: "Commission, horaires, suivi : tout reste écrit dans l'app. RDV raté = radiation." },
];

/** Onboarding shown until the company is allowed to take listings. */
export function HowItWorks({ viewer, openCount }: { viewer: Viewer; openCount: number }) {
  if (!viewer.company || viewer.canClaim) return null;
  const verified = viewer.company.status === "verified";
  const current = verified ? 1 : 0;
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-lg font-bold">Comment ça marche</p>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-full font-bold ${
                i < current ? "bg-brand text-brand-ink" : i === current ? "border-2 border-brand text-brand" : "border border-line text-muted"
              }`}
              aria-hidden="true"
            >
              {i < current ? "✓" : i + 1}
            </span>
            <span>
              <span className="block font-semibold">{s.title}</span>
              <span className="text-sm text-muted">{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
      {openCount > 0 ? (
        <p className="rounded-xl bg-brand/10 p-3 text-sm">
          <span className="font-bold text-brand">{openCount} RDV</span> publiés ces 7 derniers jours dans tes départements.
        </p>
      ) : null}
    </Card>
  );
}
