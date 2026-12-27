import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/session";
import { ClaimStatus } from "@/components/claim-status";
import { HowItWorks } from "@/components/how-it-works";
import { LiveRefresh } from "@/components/live-refresh";
import { AppointmentCard } from "@/components/appointment-card";
import { getReliability } from "@/lib/reliability";
import { ButtonLink, EmptyState } from "@/components/ui";
import { DEPARTMENTS, isValidDepartment } from "@/lib/domain/departments";
import { PRODUCTS, type Product } from "@/lib/domain/labels";
import { utcToParisParts, parisLocalToUtc , nowMs } from "@/lib/domain/time";
import { AutoSubmit } from "./auto-submit";

export const metadata: Metadata = { title: "RDV" };

const PERIODS = { tout: "Toutes dates", aujourdhui: "Aujourd'hui", demain: "Demain", semaine: "7 jours" } as const;
type Period = keyof typeof PERIODS;

export default async function AppointmentsFeed({ searchParams }: PageProps<"/rdv">) {
  const viewer = await requireMember();
  const sp = await searchParams;
  const dep = typeof sp.dep === "string" && (sp.dep === "tous" || isValidDepartment(sp.dep)) ? sp.dep : "mes";
  const product = typeof sp.produit === "string" && sp.produit in PRODUCTS ? (sp.produit as Product) : null;
  const period: Period = typeof sp.quand === "string" && sp.quand in PERIODS ? (sp.quand as Period) : "tout";

  const supabase = await createClient();
  let q = supabase
    .from("appointments")
    .select("id, company_id, starts_at, city, department, product, housing_type, commission, status, publisher:companies!appointments_company_id_fkey(name, status)")
    .eq("status", "open")
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(100);

  if (dep === "mes") q = q.in("department", viewer.departments.length ? viewer.departments : ["__none__"]);
  else if (dep !== "tous") q = q.eq("department", dep);
  if (product) q = q.eq("product", product);
  if (period !== "tout") {
    const today = utcToParisParts(new Date()).date;
    const addDays = (n: number) => utcToParisParts(new Date(nowMs() + n * 86_400_000)).date;
    const from = period === "demain" ? addDays(1) : today;
    const to = period === "aujourdhui" ? addDays(1) : period === "demain" ? addDays(2) : addDays(8);
    q = q.gte("starts_at", parisLocalToUtc(from, "00:00").toISOString()).lt("starts_at", parisLocalToUtc(to, "00:00").toISOString());
  }
  const { data: items } = await q;
  const [reliability, weekCount] = await Promise.all([
    getReliability((items ?? []).map((a) => a.company_id)),
    viewer.canClaim
      ? Promise.resolve(0)
      : supabase
          .from("appointments")
          .select("id", { count: "exact", head: true })
          .in("department", viewer.departments.length ? viewer.departments : ["__none__"])
          .gte("created_at", new Date(nowMs() - 7 * 86_400_000).toISOString())
          .then((r) => r.count ?? 0),
  ]);
  const canPublish = viewer.company.type === "regie" || viewer.company.type === "commercial";

  const link = (patch: Record<string, string>) => {
    const next = new URLSearchParams({ dep, ...(product ? { produit: product } : {}), quand: period, filtres: "1", ...patch });
    return `/rdv?${next.toString()}`;
  };

  const summary = [
    dep === "mes" ? "Mes départements" : dep === "tous" ? "Toute la France" : `Dép. ${dep}`,
    PERIODS[period],
    product ? PRODUCTS[product] : "Tous produits",
  ].join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <LiveRefresh table="appointments" channel="feed" />
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">RDV hors zone</h1>
        <Link href="/rdv/mes" className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold">
          Mes RDV
        </Link>
      </div>

      <ClaimStatus viewer={viewer} />
      <HowItWorks viewer={viewer} openCount={weekCount} />

      <details className="rounded-2xl border border-line bg-surface" open={sp.filtres === "1"}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4">
          <span className="font-semibold">Filtres</span>
          <span className="min-w-0 truncate text-sm text-muted">{summary}</span>
        </summary>
        <div className="flex flex-col gap-2 px-4 pb-4">
          <form className="flex flex-col gap-2" action="/rdv">
            <label htmlFor="dep" className="sr-only">Département</label>
            <select id="dep" name="dep" defaultValue={dep} className="min-h-12 rounded-xl border border-line bg-surface-2 px-3">
              <option value="mes">Mes départements ({viewer.departments.join(", ")})</option>
              <option value="tous">Toute la France</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.code} value={d.code}>{d.code} · {d.name}</option>
              ))}
            </select>
            <input type="hidden" name="quand" value={period} />
            {product ? <input type="hidden" name="produit" value={product} /> : null}
            <input type="hidden" name="filtres" value="1" />
            <noscript><button type="submit">Filtrer</button></noscript>
            <AutoSubmit />
          </form>

          <nav aria-label="Filtrer par date" className="flex gap-2 overflow-x-auto">
            {(Object.keys(PERIODS) as Period[]).map((p) => (
              <Chip key={p} href={link({ quand: p })} active={period === p}>{PERIODS[p]}</Chip>
            ))}
          </nav>
          <nav aria-label="Filtrer par produit" className="flex gap-2 overflow-x-auto">
            <Chip href={link({ produit: "" })} active={!product}>Tous produits</Chip>
            {(Object.keys(PRODUCTS) as Product[]).map((p) => (
              <Chip key={p} href={link({ produit: p })} active={product === p}>{PRODUCTS[p]}</Chip>
            ))}
          </nav>
        </div>
      </details>

      {items && items.length > 0 ? (
        <ul className="flex flex-col gap-3" aria-live="polite">
          {items.map((a) => (
            <li key={a.id}>
              <AppointmentCard a={a} reliability={reliability.get(a.company_id)} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={dep === "mes" ? "Aucun RDV dans tes départements pour l'instant." : "Aucun RDV avec ces filtres."}
          action={
            canPublish ? <ButtonLink href="/publier" variant="secondary">Publier un RDV hors zone</ButtonLink> : (
              <ButtonLink href="/rdv?dep=tous" variant="secondary">Voir toute la France</ButtonLink>
            )
          }
        >
          La liste se met à jour toute seule dès qu&apos;un RDV est publié.
        </EmptyState>
      )}
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={`min-h-11 shrink-0 rounded-full border px-4 py-2.5 text-sm ${active ? "border-brand bg-brand/15 font-semibold text-brand" : "border-line text-muted"}`}
    >
      {children}
    </Link>
  );
}

