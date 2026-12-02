"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { currentRun, filterSessions, isDoubles, playerMatches, rivals, table, titles, trendBuckets, byPeriod } from "@/lib/stats";
import { shortLabel } from "@/lib/periods";
import { LineChart } from "@/components/charts";
import { Back, Form, PeriodPicker, dayLabel, pct, today, useApp, useGuests, usePeriod } from "@/components/app";

export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const { data: d, name, color, call, setError, flash } = useApp();
  const router = useRouter();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const data = d!;
  const p = usePeriod("player", "all");
  const [guests, guestBox] = useGuests();
  const now = today();

  const sessions = useMemo(() => filterSessions(data, p.span, guests), [data, p.key, guests]);
  const everyone = useMemo(() => filterSessions(data, null, guests), [data, guests]);
  const row = useMemo(() => table(sessions, "all").find((r) => r.id === id), [sessions, id]);
  const singles = useMemo(() => table(sessions, "singles").find((r) => r.id === id), [sessions, id]);
  const doubles = useMemo(() => table(sessions, "doubles").find((r) => r.id === id), [sessions, id]);
  const matches = useMemo(() => playerMatches(sessions, id), [sessions, id]);
  const { opponents, partners } = useMemo(() => rivals(sessions, id), [sessions, id]);
  const crowns = useMemo(() => titles(sessions, id), [sessions, id]);
  const run = currentRun(playerMatches(everyone, id).map((x) => x.res));

  const buckets = trendBuckets(everyone, { ...(p.span ?? { from: "", to: "" }), g: p.period }, now);
  const trend = useMemo(() => {
    if (!buckets || buckets.starts.length < 2) return null;
    const ps = byPeriod(everyone, buckets.g, buckets.starts);
    return {
      labels: buckets.starts.map((s) => shortLabel(s, buckets.g)),
      values: ps.map((x) => { const r = x.rows.find((r) => r.id === id); return r ? r.pct * 100 : null; }),
      g: buckets.g,
    };
  }, [everyone, buckets?.g, buckets?.starts.join(), id]);

  if (!data.players.some((pl) => pl.id === id)) return <div className="card empty">No such player. <Link href="/players">Back to players</Link></div>;
  const label = (ids: string[]) => ids.map(name).join(" & ");
  const me = data.players.find((pl) => pl.id === id)!;
  const removeGuest = async () => {
    try {
      await call("DELETE", `/api/players/${id}`);
      flash("Guest removed");
      router.push("/players");
    } catch (e) { setError((e as Error).message); }
  };
  const when = p.period === "all" ? "" : ` in ${p.label}`;

  return (
    <>
      <div className="row spread" style={{ marginBottom: 6 }}>
        <Back href="/players">Players</Back>
        {guestBox}
      </div>
      <h2 className="playerName"><i className="dot" style={{ background: color(id) }} />{name(id)}</h2>
      <PeriodPicker p={p} allFirst />

      {!row ? (
        <div className="card empty">No games{when}.</div>
      ) : (
        <>
          <div className="tiles">
            <div><b>{pct(row.pct)}%</b><span>games won</span></div>
            <div><b>{row.won}–{row.lost}{row.drawn ? `–${row.drawn}` : ""}</b><span>matches W–L{row.drawn ? "–D" : ""}</span></div>
            <div>
              <b className={run ? (run.res === "W" ? "upTxt" : "downTxt") : ""}>{run ? `${run.n}${run.res}` : "–"}</b>
              <span>current run</span>
            </div>
            <div><b>{crowns.weeks}</b><span>weeks topped{crowns.months ? ` · ${crowns.months} mo` : ""}</span></div>
          </div>

          <div className="card">
            <div className="row spread"><h2 style={{ margin: 0 }}>Form</h2><Form form={row.form} /></div>
            <table className="t" style={{ marginTop: 8 }}>
              <thead><tr><th></th><th>P</th><th>W</th><th>L</th><th>Games</th><th>%</th></tr></thead>
              <tbody>
                {([["Singles", singles], ["Doubles", doubles]] as const).filter(([, r]) => r).map(([k, r]) => (
                  <tr key={k}>
                    <td className="name">{k}</td><td>{r!.played}</td><td>{r!.won}</td><td>{r!.lost}</td>
                    <td className="muted">{r!.gamesFor}–{r!.gamesAgainst}</td><td className="pct">{pct(r!.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(row.bagelsFor > 0 || row.bagelsAgainst > 0) && <p className="muted small note">🥯 {row.bagelsFor} given · {row.bagelsAgainst} taken</p>}
          </div>

          {trend && (
            <div className="card">
              <h2>Win % by {trend.g}</h2>
              <LineChart labels={trend.labels} series={[{ id, name: name(id), color: color(id), values: trend.values }]} />
            </div>
          )}

          {opponents.length > 0 && (
            <div className="card">
              <h2>Against (singles)</h2>
              <nav className="menu flat">
                {opponents.map((o) => (
                  <Link key={o.id} href={`/players/${id}/vs/${o.id}`}>
                    <div><b>{name(o.id)}</b><span className="muted small">{o.matches} match{o.matches === 1 ? "" : "es"}</span></div>
                    <span className={o.won > o.lost ? "upTxt score" : o.won < o.lost ? "downTxt score" : "score"}>{o.won}–{o.lost}</span>
                    <span className="chev">›</span>
                  </Link>
                ))}
              </nav>
            </div>
          )}

          {partners.length > 0 && (
            <div className="card">
              <h2>Doubles partners</h2>
              <table className="t">
                <thead><tr><th>With</th><th title="Matches">M</th><th>Games</th><th>%</th></tr></thead>
                <tbody>
                  {partners.map((x) => (
                    <tr key={x.id}>
                      <td className="name">{name(x.id)}</td><td>{x.matches}</td>
                      <td className="muted">{x.won}–{x.lost}</td><td className="pct">{pct(x.won / (x.won + x.lost || 1))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="card">
            <h2>Recent matches</h2>
            <ul className="results">
              {matches.slice(0, 6).map((x, i) => (
                <li key={i}>
                  <span className="muted small" style={{ minWidth: 74 }}>{dayLabel(x.date)}</span>
                  <i className={`res ${x.res}`}>{x.res}</i>
                  <b>{x.f}–{x.ag}</b>
                  <span>v {label(x.theirs)}{isDoubles(x.m) && x.mine.length > 1 ? <span className="muted small"> (with {label(x.mine.filter((q) => q !== id))})</span> : null}</span>
                </li>
              ))}
            </ul>
            <Link className="link small" href={`/history?player=${id}`}>All {name(id)}&apos;s results in History ›</Link>
          </div>
        </>
      )}

      {me.guest && !me.hidden && (
        <div className="removeGuest">
          {confirmRemove ? (
            <div className="confirmRow">
              <span>Remove guest <b>{name(id)}</b>? <span className="muted small">{data.sessions.some((s) => s.players.includes(id)) ? "Their past results stay in History and off the tables." : "They haven't played yet."}</span></span>
              <span className="row">
                <button className="btn ghost small" onClick={() => setConfirmRemove(false)}>Cancel</button>
                <button className="btn primary small" onClick={removeGuest}>Remove</button>
              </span>
            </div>
          ) : (
            <button className="link small" onClick={() => setConfirmRemove(true)}>Remove guest</button>
          )}
        </div>
      )}
    </>
  );
}
