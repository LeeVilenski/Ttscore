"use client";

import { useMemo, useState } from "react";
import type { Data } from "@/lib/types";
import { byPeriod, filterSessions, records } from "@/lib/stats";
import { lastN, periodLabel, shortLabel, type Gran } from "@/lib/periods";
import { BarChart, LineChart, OVERFLOW, SERIES } from "./charts";

const COUNT: Record<"week" | "month", number> = { week: 12, month: 12 };

export default function StatsTab({ data, name, today }: { data: Data; name: (id: string) => string; today: string }) {
  const [gran, setGran] = useState<"week" | "month">("week");
  const [guests, setGuests] = useState(false);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const hasGuests = data.players.some((p) => p.guest);

  // Colour follows the player (their place in the player list), never their rank.
  const colorOf = useMemo(() => {
    const order = [...data.players.filter((p) => !p.guest), ...data.players.filter((p) => p.guest)];
    const m = new Map(order.map((p, i) => [p.id, SERIES[i] ?? OVERFLOW]));
    return (id: string) => m.get(id) ?? OVERFLOW;
  }, [data]);

  const starts = useMemo(() => lastN(today, gran, COUNT[gran]), [today, gran]);
  const all = useMemo(() => filterSessions(data, null, guests), [data, guests]);
  const periods = useMemo(() => byPeriod(all, gran, starts), [all, gran, starts]);
  const rec = useMemo(() => records(all), [all]);
  const labels = starts.map((s) => shortLabel(s, gran));

  const players = useMemo(() => {
    const seen = new Set(periods.flatMap((p) => p.rows.map((r) => r.id)));
    return data.players.filter((p) => seen.has(p.id)).map((p) => p.id);
  }, [periods, data]);

  const series = players
    .filter((id) => !hidden.has(id))
    .map((id) => ({
      id, name: name(id), color: colorOf(id),
      values: periods.map((p) => {
        const r = p.rows.find((r) => r.id === id);
        return r ? r.pct * 100 : null;
      }),
    }));

  const titles = new Map<string, number>();
  for (const p of periods) if (p.champ) titles.set(p.champ.id, (titles.get(p.champ.id) ?? 0) + 1);
  const unit = gran === "week" ? "week" : "month";
  const toggle = (id: string) => {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    setHidden(next);
  };
  const label = (ids: string[]) => ids.map(name).join(" & ");
  const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <>
      <div className="row spread" style={{ marginBottom: 12 }}>
        <div className="seg" style={{ flex: 1, maxWidth: 260 }}>
          <button className={gran === "week" ? "on" : ""} onClick={() => setGran("week")}>Weekly</button>
          <button className={gran === "month" ? "on" : ""} onClick={() => setGran("month")}>Monthly</button>
        </div>
        {hasGuests && (
          <label className="row small muted">
            <input type="checkbox" checked={guests} onChange={(e) => setGuests(e.target.checked)} /> Include guests
          </label>
        )}
      </div>

      <div className="card">
        <h2>Win % by {unit}</h2>
        {players.length === 0 ? (
          <div className="empty">No games in the last {COUNT[gran]} {unit}s.</div>
        ) : (
          <>
            <div className="legend">
              {players.map((id) => (
                <button key={id} className={hidden.has(id) ? "off" : ""} onClick={() => toggle(id)}>
                  <i style={{ background: colorOf(id) }} />{name(id)}
                </button>
              ))}
            </div>
            <LineChart labels={labels} series={series} />
            <p className="muted small note">Share of games won each {unit}. Tap a name to hide it.</p>
          </>
        )}
      </div>

      <div className="card">
        <h2>Matches played per {unit}</h2>
        <BarChart labels={labels} values={periods.map((p) => p.matches)} unit="matches" />
      </div>

      <div className="card">
        <h2>Player of the {unit}</h2>
        {titles.size > 0 && (
          <div className="tally" style={{ marginBottom: 10 }}>
            {[...titles].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
              <div key={id}><span className="crown">👑 </span>{name(id)}<b>{n}</b></div>
            ))}
          </div>
        )}
        <table className="t">
          <thead><tr><th>{gran === "week" ? "Week" : "Month"}</th><th>Top</th><th>%</th><th title="Matches">M</th></tr></thead>
          <tbody>
            {[...periods].reverse().map((p) => (
              <tr key={p.start}>
                <td className="name">{gran === "week" ? `w/c ${shortLabel(p.start, gran)}` : periodLabel(p.start, gran)}</td>
                <td>{p.champ ? name(p.champ.id) : p.matches ? <span className="muted">Tied</span> : <span className="muted">–</span>}</td>
                <td className="pct">{p.champ ? Math.round(p.champ.pct * 100) : ""}</td>
                <td className="muted">{p.matches || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Records · all time</h2>
        <ul className="records">
          {rec.streak && <li><span>Longest winning run</span><b>{name(rec.streak.id)} · {rec.streak.n} matches</b></li>}
          {rec.biggest && (
            <li><span>Biggest win</span>
              <b>{rec.biggest.m.sa > rec.biggest.m.sb
                ? `${label(rec.biggest.m.a)} ${rec.biggest.m.sa}–${rec.biggest.m.sb} ${label(rec.biggest.m.b)}`
                : `${label(rec.biggest.m.b)} ${rec.biggest.m.sb}–${rec.biggest.m.sa} ${label(rec.biggest.m.a)}`}
                <small>{day(rec.biggest.date)}</small></b>
            </li>
          )}
          {rec.bestDay && <li><span>Most games won in a day</span><b>{name(rec.bestDay.id)} · {rec.bestDay.games}<small>{day(rec.bestDay.date)}</small></b></li>}
          {rec.bagels && <li><span>Most bagels given</span><b>{name(rec.bagels.id)} · {rec.bagels.n} 🥯</b></li>}
          {!rec.streak && !rec.biggest && <li className="muted">No results yet.</li>}
        </ul>
      </div>

      {(rec.current.length > 0 || rec.attendance.length > 0) && (
        <div className="card">
          <h2>Form & attendance</h2>
          <table className="t">
            <thead><tr><th>Player</th><th title="Current run of wins or losses">Run</th><th title="Days played">Days</th></tr></thead>
            <tbody>
              {rec.attendance.map((a) => {
                const c = rec.current.find((c) => c.id === a.id);
                return (
                  <tr key={a.id}>
                    <td className="name">{name(a.id)}</td>
                    <td className={c ? (c.res === "W" ? "runW" : "runL") : "muted"}>{c ? `${c.n}${c.res}` : "–"}</td>
                    <td>{a.days}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
