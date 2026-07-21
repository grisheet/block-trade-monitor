"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Overview", key: "O", glyph: "▦" },
  { href: "/screener", label: "Screener", key: "S", glyph: "⋔" },
  { href: "/alerts", label: "Alerts", key: "A", glyph: "◈" },
];

export default function Sidebar({ watchlist }: { watchlist: { ticker: string; sector: string }[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex flex-col h-full" aria-label="Main">
      <div className="h-11 flex items-center gap-2 px-3 border-b border-line shrink-0">
        <span className="w-[18px] h-[18px] rounded-sm bg-accent-wash border border-accent-dim grid place-items-center text-accent text-[10px] font-bold">
          B
        </span>
        <span className="text-[12px] font-semibold tracking-tight">Block Monitor</span>
      </div>

      <ul className="p-2 space-y-0.5">
        {NAV.map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 h-7 px-2 rounded-sm text-[12px] ${
                  active
                    ? "bg-accent-wash text-accent font-semibold"
                    : "text-ink-muted hover:text-ink hover:bg-surface-2"
                }`}
              >
                <span className="text-[11px] w-3 text-center opacity-70" aria-hidden>
                  {n.glyph}
                </span>
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="px-3 pt-2 pb-1 hairline mt-1">
        <span className="eyebrow">Watchlist</span>
      </div>
      <ul className="px-2 pb-2 overflow-y-auto scroll-thin flex-1 space-y-0.5">
        {watchlist.map((t) => {
          const active = pathname === `/ticker/${t.ticker}`;
          return (
            <li key={t.ticker}>
              <Link
                href={`/ticker/${t.ticker}`}
                onClick={() => setOpen(false)}
                className={`flex items-center justify-between h-6 px-2 rounded-sm text-[11px] ${
                  active ? "bg-accent-wash text-accent" : "text-ink-muted hover:text-ink hover:bg-surface-2"
                }`}
              >
                <span className="num font-semibold">{t.ticker}</span>
                <span className="text-[10px] text-ink-faint truncate ml-2 max-w-[92px]">{t.sector}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <>
      <button
        className="btn md:hidden fixed bottom-4 left-4 z-40 shadow-lg"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Toggle navigation"
      >
        ☰ Menu
      </button>

      <aside className="hidden md:block w-[186px] shrink-0 border-r border-line bg-surface-1 h-screen sticky top-0">
        {nav}
      </aside>

      {open && (
        <div className="md:hidden fixed inset-0 z-40 flex">
          <div className="w-[212px] bg-surface-1 border-r border-line h-full">{nav}</div>
          <button
            className="flex-1 bg-black/50"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          />
        </div>
      )}
    </>
  );
}
