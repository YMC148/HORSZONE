import Link from "next/link";
import { formatSlot, relativeDay } from "@/lib/domain/time";
import { APPOINTMENT_STATUS, HOUSING, PRODUCTS, type AppointmentStatus, type HousingType, type Product } from "@/lib/domain/labels";
import { Badge } from "@/components/ui";
import { ReliabilityBadge } from "@/components/reliability";
import type { Reliability } from "@/lib/reliability";

export type AppointmentCardData = {
  id: string;
  starts_at: string;
  city: string;
  department: string;
  product: Product;
  housing_type: HousingType;
  commission: string | null;
  status: AppointmentStatus;
  company_id?: string;
  publisher?: { name: string; status: string } | null;
};

export function AppointmentCard({ a, showStatus = false, reliability }: { a: AppointmentCardData; showStatus?: boolean; reliability?: Reliability }) {
  const rel = relativeDay(a.starts_at);
  return (
    <Link
      href={`/rdv/${a.id}`}
      className="block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-muted active:bg-surface-2"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {rel ? <p className="text-sm font-semibold text-gold">{rel}</p> : null}
          <p className="whitespace-nowrap text-lg font-bold">{formatSlot(a.starts_at)}</p>
          <p className="text-muted">
            {a.city} ({a.department}) · {HOUSING[a.housing_type]}
          </p>
        </div>
        {showStatus ? (
          <Badge tone={APPOINTMENT_STATUS[a.status].tone}>{APPOINTMENT_STATUS[a.status].label}</Badge>
        ) : (
          <Badge tone="neutral">{PRODUCTS[a.product]}</Badge>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="font-semibold text-brand">{a.commission ? `Commission : ${a.commission}` : "Commission à discuter"}</p>
        {a.publisher ? (
          <p className="shrink-0 text-right text-sm text-muted">
            {a.publisher.name}
            {a.publisher.status === "verified" ? <span className="text-brand"> ✓</span> : null}
            {!showStatus ? <span className="block text-xs"><ReliabilityBadge r={reliability} /></span> : null}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
