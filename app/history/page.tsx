"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Session } from "@/lib/types";
import { FORMAT_LABEL } from "@/lib/types";
import { champion, sessionResult, table } from "@/lib/stats";
import { periodStart, shortLabel } from "@/lib/periods";
import { dayLabel, useApp } from "@/components/app";

export default function HistoryPage() {
  const { data: d, name, call, setError, periods } = useApp();
  const data = d!;
  const router = useRouter();
  const [confirm, setConfirm] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; date: string } | null>(null);

  // ?player=ed arrives from a player's page.
  useEffect(() => {
    setWho(new URLSearchParams(window.location.search).get("player"));
  }, []);
  const pick = (id: string | null) => {
    setWho(id);
    window.history.replaceState(null, "", id ? `/history?player=${id}` : "/history");
  };

  const sessions = [...data.sessions]
    .filter((s) => !who || s.players.includes(who))
    .sort((x, y) => (y.date + y.createdAt).localeCompare(x.date + x.createdAt));

  const weeks: { start: string; sessions: Session[] }[] = [];
  for (const s of sessions) {
    const k = periodStart(s.date, "week");
    if (weeks[weeks.length - 1]?.start !== k) weeks.push({ start: k, sessions: [] });
    weeks[weeks.length - 1].sessions.push(s);
  }

  const del = async (s: Session) => {
    try { await call("DELETE", `/api/sessions/${s.id}`); } catch (e) { setError((e as Error).message); }
    setConfirm(null);
  };
  const saveDate = async () => {
    if (!editing) return;
    try {
      await call("PATCH", `/api/sessions/${editing.id}`, { date: editing.date });
      setEditing(null);
    } catch (e) { setError((e as Error).message); }
  };
  const openWeek = (start: string) => {
    periods.set("table", { period: "week", start });
    router.push("/table");
  };
  const label = (ids: string[]) => ids.map(name).join(" & ");
  const played = data.players.filter((p) => !p.hidden && data.sessions.some((s) => s.players.includes(p.id)));

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className={`chip ${!who ? "on" : ""}`} onClick={() => pick(null)}>Everyone</button>
        {played.map((p) => (
          <button key={p.id} className={`chip ${who === p.id ? "on" : ""} ${p.guest ? "guest" : ""}`} onClick={() => pick(p.id)}>{p.name}</button>
        ))}
      </div>

      {!weeks.length && <div className="card empty">Nothing saved yet.</div>}

      {weeks.map((w) => {
        const champ = champion(table(w.sessions, "all"));
        return (
          <section key={w.start}>
            <button className="weekHead" onClick={() => openWeek(w.start)}>
              <span>Week of {shortLabel(w.start, "week")}</span>
              <span className="muted small">{champ && !who ? <>👑 {name(champ.id)} · </> : null}Table ›</span>
            </button>
            {w.sessions.map((s) => {
              const r = sessionResult(s);
              return (
                <div key={s.id} className="card">
                  <div className="row spread">
                    <span className="when">{dayLabel(s.date)}</span>
                    <span className="badge">{FORMAT_LABEL[s.format]}</span>
                  </div>
                  <ul className="results fixtures">
                    {s.matches.map((m, k) => (
                      <li key={k}>
                        <span className={m.sa > m.sb ? "win" : ""}>{label(m.a)}</span>
                        <b>{m.sa}–{m.sb}</b>
                        <span className={m.sb > m.sa ? "win" : ""}>{label(m.b)}</span>
                        {(m.ba || m.bb) ? <span className="small"> 🥯{(m.ba ?? 0) + (m.bb ?? 0)}</span> : null}
                      </li>
                    ))}
                  </ul>
                  {s.matches.length > 1 && (
                    <div className="tally" style={{ marginTop: 8 }}>
                      {r.sorted.map(([id, n]) => (
                        <div key={id}>{id === r.winner && <span className="crown">👑 </span>}{name(id)}<b>{n}</b></div>
                      ))}
                    </div>
                  )}
                  <div className="row spread" style={{ marginTop: 6 }}>
                    {editing?.id === s.id ? (
                      <span className="row">
                        <input type="date" className="date" value={editing.date} onChange={(e) => setEditing({ id: s.id, date: e.target.value })} />
                        <button className="link small" onClick={() => setEditing(null)}>Cancel</button>
                        <button className="btn primary small" disabled={!editing.date || editing.date === s.date} onClick={saveDate}>Save</button>
                      </span>
                    ) : (
                      <button className="link small" onClick={() => { setConfirm(null); setEditing({ id: s.id, date: s.date }); }}>Change date</button>
                    )}
                    {editing?.id === s.id ? <span /> : confirm === s.id ? (
                      <span>
                        <button className="link small" onClick={() => setConfirm(null)}>Cancel</button>
                        <button className="btn primary small" onClick={() => del(s)}>Delete</button>
                      </span>
                    ) : (
                      <button className="link small" onClick={() => setConfirm(s.id)}>Delete</button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      {who && <p className="muted small" style={{ textAlign: "center" }}><Link href={`/players/${who}`}>{name(who)}&apos;s page ›</Link></p>}
    </>
  );
}
