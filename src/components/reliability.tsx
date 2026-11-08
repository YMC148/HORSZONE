import type { Reliability } from "@/lib/reliability";

/** "92 % fiable · 12 menés à bien" or "Nouveau". Score shown from 3 known outcomes. */
export function ReliabilityBadge({ r }: { r?: Reliability }) {
  if (!r || r.score === null) {
    return <span className="text-muted">Nouveau{r && r.completed ? ` · ${r.completed} mené${r.completed > 1 ? "s" : ""} à bien` : ""}</span>;
  }
  const tone = r.score >= 90 ? "text-brand" : r.score >= 70 ? "text-warning" : "text-danger";
  return (
    <span>
      <span className={`font-semibold ${tone}`}>{r.score} % fiable</span>
      <span className="text-muted"> · {r.completed} mené{r.completed > 1 ? "s" : ""} à bien{r.sanctioned ? ` · ${r.sanctioned} litige${r.sanctioned > 1 ? "s" : ""}` : ""}</span>
    </span>
  );
}
