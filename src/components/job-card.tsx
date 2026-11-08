import Link from "next/link";
import { AIDS, JOB_STATUS, JOB_TYPES, formatEuros, type JobStatus, type JobType } from "@/lib/domain/labels";
import { Badge } from "@/components/ui";
import { ReliabilityBadge } from "@/components/reliability";
import type { Reliability } from "@/lib/reliability";

export type JobCardData = {
  id: string;
  job_type: JobType;
  power_or_model: string;
  city: string;
  department: string;
  date_from: string;
  date_to: string;
  duration_days: number;
  price_eur: number;
  is_aided: boolean;
  aid_types: string[];
  status: JobStatus;
  proposed_to?: string | null;
  company_id?: string;
  publisher?: { name: string; status: string } | null;
};

export function formatDay(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

export function JobCard({ j, showStatus = false, reliability }: { j: JobCardData; showStatus?: boolean; reliability?: Reliability }) {
  const window = j.date_from === j.date_to ? `le ${formatDay(j.date_from)}` : `du ${formatDay(j.date_from)} au ${formatDay(j.date_to)}`;
  return (
    <Link href={`/chantiers/${j.id}`} className="block rounded-2xl border border-line bg-surface p-4 hover:border-muted active:bg-surface-2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">{JOB_TYPES[j.job_type]} · {j.power_or_model}</p>
          <p className="text-muted">{j.city} ({j.department}) · {window}</p>
        </div>
        {showStatus ? <Badge tone={JOB_STATUS[j.status].tone}>{JOB_STATUS[j.status].label}</Badge> : j.proposed_to ? <Badge tone="wait">Pour toi</Badge> : null}
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <p className="font-semibold text-brand">{formatEuros(j.price_eur)} HT au forfait · {Number(j.duration_days)} j</p>
        {j.is_aided ? <Badge tone="neutral">Aidé : {j.aid_types.map((a) => AIDS[a]).join(", ")} · RGE requis</Badge> : null}
      </div>
      {j.publisher ? (
        <p className="mt-2 text-sm text-muted">
          {j.publisher.name}{j.publisher.status === "verified" ? <span className="text-brand"> ✓</span> : null}
          {!showStatus ? <> · <ReliabilityBadge r={reliability} /></> : null}
        </p>
      ) : null}
    </Link>
  );
}
