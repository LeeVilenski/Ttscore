"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Data } from "@/lib/types";
import { periodLabel, periodStart, range, shift, type Gran } from "@/lib/periods";
import { OVERFLOW, SERIES } from "./charts";

export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

export type Call = (m: string, u: string, b?: object) => Promise<Data & { newId?: string }>;

/* ---------------- Data, loaded once and shared by every page ---------------- */

type Ctx = {
  data: Data | null;
  name: (id: string) => string;
  color: (id: string) => string;
  call: Call;
  error: string;
  setError: (e: string) => void;
  flash: (msg: string) => void;
  periods: Map<string, PeriodState>;
  guests: boolean;
  setGuests: (v: boolean) => void;
};
const DataCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(DataCtx);
  if (!c) throw new Error("useApp outside AppShell");
  return c;
}

/** Load the data, render the header, page and bottom tabs. */
export function AppShell({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [periods] = useState(() => new Map<string, PeriodState>());
  const [guests, setGuests] = useState(false);

  useEffect(() => {
    fetch("/api/data", { cache: "no-store" })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("Couldn't load results"));
  }, []);

  const name = useCallback((id: string) => data?.players.find((p) => p.id === id)?.name ?? id, [data]);

  // Colour follows the player (their place in the player list), never their rank.
  const color = useMemo(() => {
    const ps = data?.players ?? [];
    const order = [...ps.filter((p) => !p.guest), ...ps.filter((p) => p.guest)];
    const m = new Map(order.map((p, i) => [p.id, SERIES[i] ?? OVERFLOW]));
    return (id: string) => m.get(id) ?? OVERFLOW;
  }, [data]);

  const call: Call = useCallback(async (method, url, body) => {
    setError("");
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Something went wrong");
    setData(json);
    return json;
  }, []);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2000);
  }, []);

  const path = usePathname();
  const tabs = [
    { href: "/", label: "+ Add" },
    { href: "/table", label: "Table" },
    { href: "/stats", label: "Stats" },
    { href: "/players", label: "Players" },
    { href: "/history", label: "History" },
  ];
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <DataCtx.Provider value={{ data, name, color, call, error, setError, flash, periods, guests, setGuests }}>
      <header className="mast">
        <div className="mastIn">
          <h1><Link href="/table"><i className="ball" aria-hidden />Lunchtime<span>TT</span></Link></h1>
          <div className="mastRight">
            <span className={toast ? "toast" : "mastMeta"}>{toast || (data ? `${data.sessions.length} sessions` : "Loading…")}</span>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <nav className="tabs">
        <div className="tabsIn">
          {tabs.map((t) => (
            <Link key={t.href} href={t.href} className={`${active(t.href) ? "on" : ""} ${t.href === "/" ? "add" : ""}`}>{t.label}</Link>
          ))}
        </div>
      </nav>
      <main className="wrap">
        {error && <div className="err">{error}</div>}
        {data && children}
      </main>
    </DataCtx.Provider>
  );
}

/* ---------------- Theme ---------------- */

type Theme = "auto" | "light" | "dark";
const NEXT_THEME: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };

/** Masthead button cycling Auto (follow the phone) → Light → Dark, remembered on this device. */
function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => {
    try {
      const t = localStorage.getItem("tt-theme");
      if (t === "light" || t === "dark") setTheme(t);
    } catch {}
  }, []);
  const pick = (t: Theme) => {
    setTheme(t);
    if (t === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
    try {
      if (t === "auto") localStorage.removeItem("tt-theme");
      else localStorage.setItem("tt-theme", t);
    } catch {}
  };
  const icon = theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐";
  const label = theme === "auto" ? "Auto" : theme === "light" ? "Light" : "Dark";
  return (
    <button className="themeBtn" onClick={() => pick(NEXT_THEME[theme])} aria-label={`Theme: ${label}. Tap to change.`} title="Theme: Auto follows your phone">
      <span aria-hidden>{icon}</span>{label}
    </button>
  );
}

/** "‹ Players" link at the top of drill-down pages (the home-screen app has no browser back button). */
export function Back({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="back">‹ {children}</Link>;
}

/* ---------------- Period picker ---------------- */

export type Period = Gran | "all";
export type PeriodState = { period: Period; start: string };

/**
 * A period choice that's remembered per screen (key) for the visit,
 * so going into a player and back keeps the Table on the same week.
 */
export function usePeriod(key: string, initial: Period) {
  const { data, periods } = useApp();
  const now = today();
  // Open on the period holding the most recent result, so a table isn't empty on a Monday.
  const anchor = data?.sessions.map((s) => s.date).filter((d) => d <= now).sort().pop() ?? now;
  const [st, setSt] = useState<PeriodState>(
    () => periods.get(key) ?? { period: initial, start: periodStart(anchor, initial === "all" ? "year" : initial) }
  );
  const set = (s: PeriodState) => { periods.set(key, s); setSt(s); };
  return {
    ...st,
    key: `${st.period}:${st.start}`, // stable memo key
    span: st.period === "all" ? null : range(st.start, st.period),
    pick: (p: Period) => set({ period: p, start: p === "all" ? st.start : periodStart(anchor, p) }),
    step: (n: number) => st.period !== "all" && set({ ...st, start: shift(st.start, st.period, n) }),
    canNext: st.period !== "all" && shift(st.start, st.period, 1) <= now,
    label: st.period === "all" ? "All time" : st.period === "year" ? `${st.start.slice(0, 4)} season` : periodLabel(st.start, st.period),
  };
}

export function PeriodPicker({ p, allFirst }: { p: ReturnType<typeof usePeriod>; allFirst?: boolean }) {
  const order: Period[] = allFirst ? ["all", "year", "month", "week"] : ["week", "month", "year", "all"];
  const names: Record<Period, string> = { week: "Week", month: "Month", year: "Season", all: "All time" };
  return (
    <>
      <div className="seg" style={{ marginBottom: 8 }}>
        {order.map((k) => (
          <button key={k} className={p.period === k ? "on" : ""} onClick={() => p.pick(k)}>{names[k]}</button>
        ))}
      </div>
      {p.period !== "all" && (
        <div className="periodNav">
          <button aria-label="Previous" onClick={() => p.step(-1)}>‹</button>
          <span>{p.label}</span>
          <button aria-label="Next" disabled={!p.canNext} onClick={() => p.step(1)}>›</button>
        </div>
      )}
    </>
  );
}

/** "Include guests" toggle, shared by every screen. */
export function useGuests() {
  const { data, guests, setGuests } = useApp();
  const box = data?.players.some((p) => p.guest) ? (
    <label className="row small muted">
      <input type="checkbox" checked={guests} onChange={(e) => setGuests(e.target.checked)} /> Include guests
    </label>
  ) : null;
  return [guests, box] as const;
}

/** Last-5 form dots. */
export function Form({ form }: { form: ("W" | "D" | "L")[] }) {
  return <div className="form" title="Last 5 matches">{form.map((f, j) => <i key={j} className={f}>{f}</i>)}</div>;
}

export const pct = (x: number) => Math.round(x * 100);
export const dayLabel = (d: string, year = false) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
