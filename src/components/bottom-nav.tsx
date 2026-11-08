"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/rdv", label: "RDV", icon: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" },
  { href: "/chantiers", label: "Chantiers", icon: "M2 20h20M4 20V10l8-6 8 6v10M9 20v-6h6v6" },
  { href: "/compte", label: "Mon compte", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <div className="mx-auto flex max-w-xl items-stretch">
        {TABS.slice(0, 2).map((t) => (
          <Tab key={t.href} {...t} active={pathname.startsWith(t.href)} />
        ))}
        <div className="flex flex-1 items-center justify-center">
          <Link
            href="/publier"
            className="-mt-6 flex size-16 flex-col items-center justify-center rounded-full bg-brand text-brand-ink shadow-lg shadow-black/40 ring-4 ring-bg"
          >
            <span aria-hidden className="text-3xl leading-none">+</span>
            <span className="text-[11px] font-bold">Publier</span>
          </Link>
        </div>
        <Tab {...TABS[2]} active={pathname.startsWith(TABS[2].href)} />
      </div>
    </nav>
  );
}

function Tab({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-sm ${active ? "text-brand" : "text-muted"}`}
    >
      <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={icon} />
      </svg>
      <span className={active ? "font-semibold" : ""}>{label}</span>
    </Link>
  );
}
