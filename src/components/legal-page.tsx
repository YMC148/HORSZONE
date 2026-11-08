import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/" className="text-muted underline">← Retour</Link>
      <h1 className="mt-4 text-2xl font-bold">{title}</h1>
      <div className="my-4 rounded-2xl border-2 border-warning bg-warning/10 p-4 font-semibold text-warning" role="note">
        TEXTE PROVISOIRE — À FAIRE VALIDER PAR UN AVOCAT. Ce document n&apos;a aucune valeur juridique définitive.
      </div>
      <div className="flex flex-col gap-4 leading-relaxed text-muted [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
        {children}
      </div>
    </main>
  );
}
