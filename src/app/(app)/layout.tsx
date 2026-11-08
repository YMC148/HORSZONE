import Link from "next/link";
import { requireMember } from "@/lib/session";
import { BottomNav } from "@/components/bottom-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireMember();
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-28">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-bg/95 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur">
        <Link href="/rdv" className="flex items-center gap-2" aria-label="Hors Zone, accueil">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" width={36} height={36} className="rounded-lg" />
          <span className="text-lg font-bold tracking-wide">
            HORS <span className="text-brand">ZONE</span>
          </span>
        </Link>
        {viewer.profile?.is_admin ? (
          <Link href="/admin" className="rounded-lg border border-gold/60 px-3 py-1.5 text-sm text-gold">
            Admin
          </Link>
        ) : null}
      </header>
      <main className="px-4 py-4">{children}</main>
      <BottomNav />
    </div>
  );
}
