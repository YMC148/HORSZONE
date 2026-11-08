"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banner, Button } from "@/components/ui";

export function ClaimButton({
  id,
  disabledReason,
  claim,
  label = "Je prends ce RDV",
  commitment = "En le prenant, tu t'engages à l'honorer. Un RDV raté peut entraîner la radiation.",
}: {
  id: string;
  disabledReason?: string;
  /** Server action performing the atomic claim. */
  claim: (id: string) => Promise<{ error?: string; ok?: string } | null>;
  label?: string;
  commitment?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (disabledReason) {
    return (
      <div className="flex flex-col gap-2">
        <Button disabled className="w-full text-lg">{label}</Button>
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
            const res = await claim(id);
            if (res?.error) setError(res.error);
            router.refresh();
          })
        }
      >
        {pending ? "Prise en cours…" : label}
      </Button>
      <p className="text-center text-sm text-muted">{commitment}</p>
    </div>
  );
}
