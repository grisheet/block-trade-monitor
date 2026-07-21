"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "./ThemeProvider";
import type { TickerRef } from "@/lib/types";

/** Sticky top bar: page title slot, ticker search, session state, theme.
 *  Search is keyboard-first — "/" focuses it, arrows move, Enter navigates. */
export default function TopBar({
  tickers,
  source,
}: {
  tickers: TickerRef[];
  source: "live" | "seed";
}) {
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const matches = useMemo(() => {
    const s = q.trim().toUpperCase();
    if (!s) return tickers.slice(0, 8);
    return tickers
      .filter((t) => t.ticker.includes(s) || t.name.toUpperCase().includes(s))
      .slice(0, 8);
  }, [q, tickers]);

  useEffect(() => setCursor(0), [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  function go(sym: string) {
    setOpen(false);
    setQ("");
    inputRef.current?.blur();
    router.push(`/ticker/${sym}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, matches.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter" && matches[cursor]) {
      e.preventDefault();
      go(matches[cursor].ticker);
    }
  }

  const now = new Date();
  const sessionOpen = now.getHours() >= 9 && now.getHours() < 16;

  return (
    <header className="sticky top-0 z-30 h-11 shrink-0 border-b border-line bg-surface-1/95 backdrop-blur flex items-center gap-3 px-3">
      <div ref={wrapRef} className="relative w-[236px] max-w-[46vw]">
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search ticker"
          aria-label="Search ticker"
          role="combobox"
          aria-expanded={open}
          aria-controls="ticker-results"
          className="ctl num w-full pl-7"
        />
        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-ink-faint text-[11px]" aria-hidden>
          ⌕
        </span>
        {!q && (
          <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-ink-faint border border-line rounded-sm px-1 leading-[14px]">
            /
          </kbd>
        )}
        {open && matches.length > 0 && (
          <ul
            id="ticker-results"
            role="listbox"
            className="absolute top-8 left-0 right-0 z-50 rounded border border-line-strong bg-surface-2 py-1 shadow-xl max-h-80 overflow-y-auto scroll-thin"
          >
            {matches.map((t, i) => (
              <li key={t.ticker} role="option" aria-selected={i === cursor}>
                <button
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => go(t.ticker)}
                  className={`w-full flex items-center justify-between px-2.5 h-7 text-left ${
                    i === cursor ? "bg-accent-wash" : ""
                  }`}
                >
                  <span className={`num text-[12px] font-semibold ${i === cursor ? "text-accent" : "text-ink"}`}>
                    {t.ticker}
                  </span>
                  <span className="text-[10px] text-ink-faint truncate ml-3">{t.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex-1" />

      <div className="hidden sm:flex items-center gap-2.5 text-[10px] text-ink-faint">
        <span className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${sessionOpen ? "bg-bull" : "bg-ink-faint"}`}
            aria-hidden
          />
          {sessionOpen ? "Session open" : "Session closed"}
        </span>
        <span className="w-px h-3 bg-line" aria-hidden />
        <span title={source === "live" ? "Connected to analytics API" : "Serving exported seed data"}>
          {source === "live" ? "Live feed" : "Seed data"}
        </span>
      </div>

      <button
        onClick={toggle}
        className="btn"
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      >
        {theme === "dark" ? "◐" : "◑"}
      </button>
    </header>
  );
}
