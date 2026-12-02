"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Session } from "@/lib/types";
import { byPeriod, filterSessions, records } from "@/lib/stats";
import { lastN, periodLabel, shortLabel } from "@/lib/periods";
import { BarChart, LineChart } from "./charts";
import { dayLabel, pct, today, useApp } from "./app";

export type G = "week" | "month";

/** Weekly/Monthly choice for the Stats pages, remembered for the visit. */
export function useGran() {
  const { periods } = useApp();
  const [g, setG] = useState<G>(() => (periods.get("statsGran")?.period as G) ?? "week");
  const set = (v: G) => { periods.set("statsGran", { period: v, start: "" }); setG(v); };
  const toggle = (
    <div className="seg" style={{ marginBottom: 12, maxWidth: 260 }}>
      <button className={g === "week" ? "on" : ""} onClick={() => set("week")}>Weekly</button>
      <button className={g === "month" ? "on" : ""} onClick={() => set("month")}>Monthly</button>
    </div>
  );
  return [g, toggle] as const;
}

/** All sessions (guest setting applied) and the last 12 weeks or months of tables. */
export function usePeriods(g: G) {
  const { data, guests } = useApp();
  const all = useMemo(() => filterSessions(data!, null, guests), [data, guests]);
  const starts = useMemo(() => lastN(today(), g, 12), [g]);
  const periods = useMemo(() => byPeriod(all, g, starts), [all, g, starts]);
  return { all, starts, periods, labels: starts.map((s) => shortLabel(s, g)) };
}

export function TrendCard({ g, only }: { g: G; only?: string }) {
  const { data, name, color } = useApp();
  const { periods, labels } = usePeriods(g);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const players = data!.players.map((p) => p.id).filter((id) => periods.some((p) => p.rows.some((r) => r.id === id)));
  const series = players
    .filter((id) => !hidden.has(id) && (!only || id === only))
    .map((id) => ({
      id, name: name(id), color: color(id),
      values: periods.map((p) => {
        const r = p.rows.find((r) => r.id === id);
        return r ? r.pct * 100 : null;
      }),
    }));
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    setHidden(next);
  };
  if (!players.length) return <div className="card empty">No games in the last 12 {g}s.</div>;
  return (
    <div className="card">
      <h2>Win % by {g}</h2>
      {!only && (
        <div className="legend">
          {players.map((id) => (
            <button key={id} className={hidden.has(id) ? "off" : ""} onClick={() => toggle(id)}>
              <i style={{ background: color(id) }} />{name(id)}
            </button>
          ))}
        </div>
      )}
      <LineChart labels={labels} series={series} />
      <p className="muted small note">Share of games won each {g}{only ? "" : ". Tap a name to hide it"}.</p>
    </div>
  );
}

export function ActivityCard({ g }: { g: G }) {
  const { periods, labels } = usePeriods(g);
  return (
    <div className="card">
      <h2>Matches played per {g}</h2>
      <BarChart labels={labels} values={periods.map((p) => p.matches)} unit="matches" />
    </div>
  );
}

export function ChampionsCard({ g }: { g: G }) {
  const { name } = useApp();
  const { periods } = usePeriods(g);
  const titles = new Map<string, number>();
  for (const p of periods) if (p.champ) titles.set(p.champ.id, (titles.get(p.champ.id) ?? 0) + 1);
  return (
    <div className="card">
      <h2>Player of the {g}</h2>
      {titles.size > 0 && (
        <div className="tally" style={{ marginBottom: 10 }}>
          {[...titles].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
            <div key={id}><span className="crown">👑 </span>{name(id)}<b>{n}</b></div>
          ))}
        </div>
      )}
      <table className="t">
        <thead><tr><th>{g === "week" ? "Week" : "Month"}</th><th>Top</th><th>%</th><th title="Matches">M</th></tr></thead>
        <tbody>
          {[...periods].reverse().map((p) => (
            <tr key={p.start}>
              <td className="name">{g === "week" ? `w/c ${shortLabel(p.start, g)}` : periodLabel(p.start, g)}</td>
              <td>
                {p.champ ? <Link className="plink" href={`/players/${p.champ.id}`}>{name(p.champ.id)}</Link>
                  : <span className="muted">{p.matches ? "Tied" : "–"}</span>}
              </td>
              <td className="pct">{p.champ ? pct(p.champ.pct) : ""}</td>
              <td className="muted">{p.matches || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RecordsCard({ sessions, title = "Records · all time" }: { sessions: Session[]; title?: string }) {
  const { name } = useApp();
  const rec = useMemo(() => records(sessions), [sessions]);
  const label = (ids: string[]) => ids.map(name).join(" & ");
  const b = rec.biggest;
  return (
    <div className="card">
      <h2>{title}</h2>
      <ul className="records">
        {rec.streak && <li><span>Longest winning run</span><b>{name(rec.streak.id)} · {rec.streak.n} matches</b></li>}
        {b && (
          <li><span>Biggest win</span>
            <b>{b.m.sa > b.m.sb ? `${label(b.m.a)} ${b.m.sa}–${b.m.sb} ${label(b.m.b)}` : `${label(b.m.b)} ${b.m.sb}–${b.m.sa} ${label(b.m.a)}`}
              <small>{dayLabel(b.date, true)}</small></b>
          </li>
        )}
        {rec.bestDay && <li><span>Most games won in a day</span><b>{name(rec.bestDay.id)} · {rec.bestDay.games}<small>{dayLabel(rec.bestDay.date, true)}</small></b></li>}
        {rec.bagels && <li><span>Most bagels given</span><b>{name(rec.bagels.id)} · {rec.bagels.n} 🥯</b></li>}
        {!rec.streak && !b && <li className="muted">No results yet.</li>}
      </ul>
    </div>
  );
}
