import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Reliability = { completed: number; sanctioned: number; score: number | null };

/** Completed deals vs sanctioned reports, for several companies at once. */
export async function getReliability(companyIds: (string | null | undefined)[]): Promise<Map<string, Reliability>> {
  const ids = [...new Set(companyIds.filter((x): x is string => Boolean(x)))];
  if (!ids.length) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.rpc("company_reliability", { p_companies: ids });
  return new Map((data ?? []).map((r) => [r.company_id, { completed: r.completed, sanctioned: r.sanctioned, score: r.score }]));
}
