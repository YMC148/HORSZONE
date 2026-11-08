"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banner, Button } from "@/components/ui";
import { claimAppointmentAction } from "../actions";

export function ClaimButton({ id, disabledReason }: { id: string; disabledReason?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (disabledReason) {
    return (
      <div className="flex flex-col gap-2">
        <Button disabled className="w-full text-lg">Je prends</Button>
        <p className="text-center text-sm text-muted">{disabledReason}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {error ? <Banner tone="bad" title={error} /> : null}
      <Button
        className="min-h-14 w-full text-lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await claimAppointmentAction(id);
            if (res?.error) setError(res.error);
            router.refresh();
          })
        }
      >
        {pending ? "Prise en cours…" : "Je prends ce RDV"}
      </Button>
      <p className="text-center text-sm text-muted">En le prenant, tu t&apos;engages à l&apos;honorer. Un RDV raté peut entraîner la radiation.</p>
    </div>
  );
}
