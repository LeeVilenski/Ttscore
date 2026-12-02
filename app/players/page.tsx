"use client";

import Link from "next/link";
import { useMemo } from "react";
import { currentRun, filterSessions, playerMatches, table, titles } from "@/lib/stats";
import { Form, PeriodPicker, pct, useApp, useGuests, usePeriod } from "@/components/app";

export default function PlayersPage() {
  const { data: d, name, color } = useApp();
  const data = d!;
  const p = usePeriod("players", "all");
  const [guests, guestBox] = useGuests();
  const sessions = useMemo(() => filterSessions(data, p.span, guests), [data, p.key, guests]);
  const rows = useMemo(() => table(sessions, "all"), [sessions]);
  const everyone = useMemo(() => filterSessions(data, null, guests), [data, guests]);

  const ids = data.players.filter((pl) => !pl.hidden && (guests || !pl.guest)).map((pl) => pl.id);
  const list = ids
    .map((id) => {
      const r = rows.find((r) => r.id === id);
      const results = playerMatches(sessions, id).map((x) => x.res);
      return { id, r, run: currentRun(results), days: new Set(playerMatches(sessions, id).map((x) => x.date)).size };
    })
    .sort((a, b) => (b.r?.pct ?? -1) - (a.r?.pct ?? -1));
  const crowns = useMemo(() => Object.fromEntries(ids.map((id) => [id, titles(everyone, id)])), [everyone]);

  return (
    <>
      <PeriodPicker p={p} allFirst />
      {guestBox && <div className="row" style={{ justifyContent: "flex-end", marginBottom: 8 }}>{guestBox}</div>}
      <nav className="menu">
        {list.map(({ id, r, run, days }) => (
          <Link key={id} href={`/players/${id}`} className="playerRow">
            <i className="dot" style={{ background: color(id) }} />
            <div>
              <b>{name(id)}</b>
              <span className="muted small">
                {r ? `${r.won}W ${r.lost}L · ${days} day${days === 1 ? "" : "s"}` : "No games"}
                {run && run.n > 1 && <> · <span className={run.res === "W" ? "upTxt" : "downTxt"}>{run.n} {run.res === "W" ? "wins" : "losses"} in a row</span></>}
              </span>
              {r && <Form form={r.form} />}
            </div>
            <div className="right">
              <b className="big">{r ? `${pct(r.pct)}%` : "–"}</b>
              {(crowns[id]?.weeks ?? 0) > 0 && <span className="muted small">👑 {crowns[id].weeks} wk{crowns[id].months ? ` · ${crowns[id].months} mo` : ""}</span>}
            </div>
            <span className="chev">›</span>
          </Link>
        ))}
      </nav>
      <p className="muted small" style={{ textAlign: "center" }}>
        % of games won {p.period === "all" ? "all time" : `in ${p.label}`} · 👑 weeks / months topped, all time
      </p>
    </>
  );
}
