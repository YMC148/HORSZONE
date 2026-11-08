import Link from "next/link";
import { requireMember } from "@/lib/session";
import { BottomNav } from "@/components/bottom-nav";
import { LiveRefresh } from "@/components/live-refresh";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireMember();
  const supabase = await createClient();
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", viewer.userId)
    .is("read_at", null);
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
        <div className="flex items-center gap-2">
          {viewer.profile?.is_admin ? (
            <Link href="/admin" className="rounded-lg border border-gold/60 px-3 py-1.5 text-sm text-gold">
              Admin
            </Link>
          ) : null}
          <Link
            href="/notifications"
            className="relative flex size-11 items-center justify-center rounded-full hover:bg-surface"
            aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"}
          >
            <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
            </svg>
            {unread ? (
              <span className="absolute right-0.5 top-0.5 min-w-5 rounded-full bg-brand px-1 text-center text-xs font-bold text-brand-ink">
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </Link>
        </div>
      </header>
      <LiveRefresh table="notifications" filter={`user_id=eq.${viewer.userId}`} channel="my-notifications" />
      <main className="px-4 py-4">{children}</main>
      <BottomNav />
    </div>
  );
}
