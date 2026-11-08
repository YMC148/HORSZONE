export const TZ = "Europe/Paris";

/** Offset of Europe/Paris from UTC, in minutes, at a given instant. */
function parisOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** "2026-11-20" + "14:30" typed in France → UTC Date. */
export function parisLocalToUtc(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const naive = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes handle the DST switch correctly.
  let utc = naive - parisOffsetMinutes(new Date(naive)) * 60000;
  utc = naive - parisOffsetMinutes(new Date(utc)) * 60000;
  return new Date(utc);
}

/** UTC instant → { date: "YYYY-MM-DD", time: "HH:MM" } in Paris. */
export function utcToParisParts(at: Date): { date: string; time: string } {
  const f = new Intl.DateTimeFormat("fr-CA", {
    timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(at);
  const g = (t: string) => f.find((p) => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}

/** "jeu. 20 nov. · 14h30" */
export function formatSlot(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const day = d.toLocaleDateString("fr-FR", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).replace(":", "h");
  return `${day} · ${time}`;
}

/** "aujourd'hui", "demain", or empty. */
export function relativeDay(iso: string, now: Date = new Date()): string {
  const target = utcToParisParts(new Date(iso)).date;
  const today = utcToParisParts(now).date;
  const tomorrow = utcToParisParts(new Date(now.getTime() + 86_400_000)).date;
  return target === today ? "aujourd'hui" : target === tomorrow ? "demain" : "";
}

/** Current time for server components (rendered once per request). */
export function nowMs(): number {
  return Date.now();
}
