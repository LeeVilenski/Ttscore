"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { champion, filterSessions, headToHead, partnerships, table, type Kind } from "@/lib/stats";
import { Form, PeriodPicker, pct, useApp, useGuests, usePeriod } from "@/components/app";

type View = "league" | "h2h" | "pairs";

export default function TablePage() {
  const { data: d, name } = useApp();
  const data = d!;
  const p = usePeriod("table", "year");
  const [guests, guestBox] = useGuests();
  const [view, setView] = useState<View>("league");
  const [kind, setKind] = useState<Kind>("all");

  const sessions = useMemo(() => filterSessions(data, p.span, guests), [data, p.key, guests]);
  const rows = useMemo(() => table(sessions, kind), [sessions, kind]);
  const h2h = useMemo(() => headToHead(sessions), [sessions]);
  const pairs = useMemo(() => partnerships(sessions), [sessions]);
  const h2hPlayers = rows.map((r) => r.id).filter((id) => h2h[id]);
  const champ = champion(table(sessions, "all"));
  const matchCount = sessions.reduce((n, s) => n + s.matches.length, 0);
  const dayCount = new Set(sessions.map((s) => s.date)).size;
  const when = p.period === "all" ? "" : p.period === "year" ? ` in ${p.start.slice(0, 4)}` : ` in this ${p.period}`;

  const views: [View, string, boolean][] = [
    ["league", "League", true],
    ["h2h", "Head-to-head", h2hPlayers.length > 1],
    ["pairs", "Doubles pairs", pairs.length > 0],
  ];
  const shown = views.find(([v, , ok]) => v === view && ok) ? view : "league";

  return (
    <>
      <PeriodPicker p={p} />
      <div className="row spread" style={{ marginBottom: 12 }}>
        <span className="small muted">
          {matchCount ? `${matchCount} match${matchCount === 1 ? "" : "es"} · ${dayCount} day${dayCount === 1 ? "" : "s"}` : ""}
          {champ && <> · <span className="crown">👑</span> {name(champ.id)}</>}
        </span>
        {guestBox}
      </div>

      {views.filter(([, , ok]) => ok).length > 1 && (
        <div className="pills">
          {views.filter(([, , ok]) => ok).map(([v, label]) => (
            <button key={v} className={shown === v ? "on" : ""} onClick={() => setView(v)}>{label}</button>
          ))}
        </div>
      )}

      {shown === "league" && (
        <div className="card">
          <div className="seg" style={{ marginBottom: 10 }}>
            {(["all", "singles", "doubles"] as Kind[]).map((k) => (
              <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                {k === "all" ? "All" : k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          {rows.length === 0 ? (
            <div className="empty">No results{when}.</div>
          ) : (
            <table className="t">
              <thead>
                <tr><th>Player</th><th title="Matches played">P</th><th title="Matches won">W</th><th title="Matches lost">L</th><th>Games</th><th title="Share of games won">%</th><th title="Bagels given / taken">🥯</th></tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td className="name">
                      <Link href={`/players/${r.id}`} className="plink"><span className="pos">{i + 1}</span>{name(r.id)}</Link>
                      <Form form={r.form} />
                    </td>
                    <td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                    <td className="muted">{r.gamesFor}–{r.gamesAgainst}</td>
                    <td className="pct">{pct(r.pct)}</td>
                    <td>{r.bagelsFor}/{r.bagelsAgainst}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted small note">Ranked by % of games won · tap a name for their page</p>
        </div>
      )}

      {shown === "h2h" && (
        <div className="card h2h">
          <p className="muted small" style={{ marginTop: 0 }}>Singles games won by the row player. Tap a score for the full rivalry.</p>
          <table className="t">
            <thead>
              <tr><th></th>{h2hPlayers.map((c) => <th key={c}>{name(c)}</th>)}</tr>
            </thead>
            <tbody>
              {h2hPlayers.map((r) => (
                <tr key={r}>
                  <td className="name">{name(r)}</td>
                  {h2hPlayers.map((c) => {
                    if (r === c) return <td key={c} className="self">–</td>;
                    const w = h2h[r]?.[c] ?? 0, l = h2h[c]?.[r] ?? 0;
                    return (
                      <td key={c} className={w > l ? "ahead" : ""}>
                        {w + l ? <Link href={`/players/${r}/vs/${c}`} className="plink">{w}–{l}</Link> : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {shown === "pairs" && (
        <div className="card">
          <table className="t">
            <thead><tr><th>Pair</th><th>W</th><th>L</th><th>%</th></tr></thead>
            <tbody>
              {pairs.map((x) => (
                <tr key={x.pair.join()}>
                  <td className="name">{name(x.pair[0])} & {name(x.pair[1])}</td>
                  <td>{x.won}</td><td>{x.lost}</td>
                  <td className="pct">{pct(x.won / (x.won + x.lost))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small note">Doubles games won and lost together</p>
        </div>
      )}
    </>
  );
}
