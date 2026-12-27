import Link from "next/link";
import { requireAdmin } from "@/lib/session";

const LINKS = [
  { href: "/admin", label: "Tableau de bord" },
  { href: "/admin/entreprises", label: "Entreprises" },
  { href: "/admin/abonnements", label: "Abonnements" },
  { href: "/admin/signalements", label: "Signalements" },
  { href: "/admin/reglages", label: "Réglages" },
  { href: "/admin/journal", label: "Journal" },
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <div className="mx-auto min-h-dvh max-w-4xl pb-16">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="flex items-center justify-between py-2">
          <p className="font-bold">
            HORS <span className="text-brand">ZONE</span> <span className="text-gold">· Admin</span>
          </p>
          <Link href="/rdv" className="text-sm text-muted underline">
            Retour à l&apos;app
          </Link>
        </div>
        <nav aria-label="Admin" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="min-h-10 shrink-0 rounded-lg bg-surface px-3 py-2 text-sm hover:bg-surface-2">
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="px-4 py-4">{children}</main>
    </div>
  );
}
