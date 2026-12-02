"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Data, Format, Game, Session } from "@/lib/types";
import { FORMAT_LABEL } from "@/lib/types";
import {
  PLANNED_COUNT, filterSessions, headToHead, partnerships, plannedSides, sessionResult, table, winners, losers,
  type Kind,
} from "@/lib/stats";

type Tab = "table" | "log" | "history";

type Draft = {
  format: Format;
  players: string[];
  date: string;
  started: boolean;
  games: Game[];
  override: { a: string[]; b: string[] } | null;
};

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
const newDraft = (): Draft => ({ format: "singles", players: [], date: today(), started: false, games: [], override: null });
const NEEDED: Record<Format, number> = { singles: 2, threeway: 3, doubles: 4, custom: 2 };

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {}
}

export default function Home() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("table");
  const [pin, setPin] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    setPin(load("tt-pin", ""));
    if (load<Draft | null>("tt-draft", null)?.started) setTab("log");
    fetch("/api/data", { cache: "no-store" })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("Couldn't load results"));
  }, []);

  const name = useCallback(
    (id: string) => data?.players.find((p) => p.id === id)?.name ?? id,
    [data]
  );

  const call = useCallback(
    async (method: string, url: string, body: object) => {
      setError("");
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, pin }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setPin("");
        save("tt-pin", null);
        throw new Error("Wrong PIN, please enter it again");
      }
      if (!res.ok) throw new Error(json.error || "Something went wrong");
      setData(json);
      return json;
    },
    [pin]
  );

  return (
    <div className="wrap">
      <header className="top">
        <h1>Lunchtime <span>TT</span></h1>
        <span className="muted small">{data ? `${data.sessions.length} sessions` : "Loading…"}</span>
      </header>
      {error && <div className="err">{error}</div>}
      {data && tab === "table" && <TableTab data={data} name={name} />}
      {data && tab === "log" && (
        <LogTab
          data={data} name={name} pin={pin}
          setPin={(p) => { setPin(p); save("tt-pin", p); }}
          call={call} setError={setError} done={() => setTab("history")}
        />
      )}
      {data && tab === "history" && <HistoryTab data={data} name={name} pin={pin} call={call} setError={setError} />}
      <nav className="tabs">
        <button className={tab === "table" ? "on" : ""} onClick={() => setTab("table")}>Table</button>
        <button className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>+ Log games</button>
        <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>History</button>
      </nav>
    </div>
  );
}

/* ---------------- Table ---------------- */

function TableTab({ data, name }: { data: Data; name: (id: string) => string }) {
  const years = useMemo(() => {
    const ys = new Set(data.sessions.map((s) => s.date.slice(0, 4)));
    ys.add(today().slice(0, 4));
    return [...ys].sort().reverse();
  }, [data]);
  const latestWithGames = years.find((y) => data.sessions.some((s) => s.date.startsWith(y))) ?? years[0];
  const [season, setSeason] = useState<string>(latestWithGames);
  const [kind, setKind] = useState<Kind>("all");
  const [guests, setGuests] = useState(false);
  const hasGuests = data.players.some((p) => p.guest);

  const sessions = useMemo(() => filterSessions(data, season, guests), [data, season, guests]);
  const rows = useMemo(() => table(sessions, kind), [sessions, kind]);
  const h2h = useMemo(() => headToHead(sessions), [sessions]);
  const pairs = useMemo(() => partnerships(sessions), [sessions]);
  const h2hPlayers = rows.map((r) => r.id).filter((id) => h2h[id] || Object.values(h2h).some((m) => m[id]));

  return (
    <>
      <div className="row spread" style={{ marginBottom: 12 }}>
        <select value={season} onChange={(e) => setSeason(e.target.value)}>
          {years.map((y) => <option key={y} value={y}>{y} season</option>)}
          <option value="all">All time</option>
        </select>
        {hasGuests && (
          <label className="row small muted">
            <input type="checkbox" checked={guests} onChange={(e) => setGuests(e.target.checked)} /> Include guests
          </label>
        )}
      </div>

      <div className="card">
        <div className="seg" style={{ marginBottom: 10 }}>
          {(["all", "singles", "doubles"] as Kind[]).map((k) => (
            <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
              {k === "all" ? "All games" : k[0].toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <div className="empty">No games logged yet{season !== "all" ? ` in ${season}` : ""}.</div>
        ) : (
          <table className="t">
            <thead>
              <tr><th>Player</th><th>P</th><th>W</th><th>L</th><th>Win%</th><th title="Bagels given / taken">🥯 +/−</th><th title="Sessions won">🏆</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td className="name">
                    <span className="pos">{i + 1}</span>{name(r.id)}
                    <div className="form" title="Last 5 games">{r.form.map((f, j) => <i key={j} className={f} />)}</div>
                  </td>
                  <td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                  <td className="pct">{Math.round(r.pct * 100)}%</td>
                  <td>{r.bagelsFor}/{r.bagelsAgainst}</td>
                  <td>{r.sessionWins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {kind !== "doubles" && h2hPlayers.length > 1 && (
        <div className="card h2h">
          <h2>Singles head-to-head</h2>
          <table className="t">
            <thead>
              <tr><th className="small">Row beat col</th>{h2hPlayers.map((c) => <th key={c}>{name(c)}</th>)}</tr>
            </thead>
            <tbody>
              {h2hPlayers.map((r) => (
                <tr key={r}>
                  <td className="name">{name(r)}</td>
                  {h2hPlayers.map((c) => {
                    if (r === c) return <td key={c} className="self">–</td>;
                    const w = h2h[r]?.[c] ?? 0, l = h2h[c]?.[r] ?? 0;
                    return <td key={c} className={w > l ? "ahead" : ""}>{w}–{l}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {kind !== "singles" && pairs.length > 0 && (
        <div className="card">
          <h2>Doubles partnerships</h2>
          <table className="t">
            <thead><tr><th>Pair</th><th>W</th><th>L</th><th>Win%</th></tr></thead>
            <tbody>
              {pairs.map((p) => (
                <tr key={p.pair.join()}>
                  <td className="name">{name(p.pair[0])} & {name(p.pair[1])}</td>
                  <td>{p.won}</td><td>{p.lost}</td>
                  <td className="pct">{Math.round((p.won / (p.won + p.lost)) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small" style={{ textAlign: "center" }}>
        🥯 = a game won 11–0 · 🏆 = sessions won outright (most games won)
      </p>
    </>
  );
}

/* ---------------- Log ---------------- */

function LogTab(props: {
  data: Data; name: (id: string) => string; pin: string; setPin: (p: string) => void;
  call: (m: string, u: string, b: object) => Promise<Data & { newId?: string }>;
  setError: (e: string) => void; done: () => void;
}) {
  const { data, name, pin, setPin, call, setError, done } = props;
  const [draft, setDraftState] = useState<Draft>(newDraft);
  const [bagel, setBagel] = useState(false);
  const [editSides, setEditSides] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => { setDraftState(load("tt-draft", newDraft())); }, []);
  const setDraft = (d: Draft) => { setDraftState(d); save("tt-draft", d); };

  const regulars = data.players.filter((p) => !p.guest);
  const guestList = data.players.filter((p) => p.guest);

  if (!pin) {
    return (
      <div className="card">
        <h2>Enter the group PIN</h2>
        <p className="muted small">Needed once on this phone so only the group can log results.</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (pinInput.trim()) setPin(pinInput.trim()); }}>
          <input type="password" inputMode="numeric" placeholder="PIN" value={pinInput} onChange={(e) => setPinInput(e.target.value)} />
          <button className="btn primary">Save</button>
        </form>
      </div>
    );
  }

  /* --- setup --- */
  if (!draft.started) {
    const n = draft.players.length;
    const ok = draft.format === "custom" ? n >= 2 : n === NEEDED[draft.format];
    const toggle = (id: string) => {
      const has = draft.players.includes(id);
      setDraft({ ...draft, players: has ? draft.players.filter((p) => p !== id) : [...draft.players, id] });
    };
    const addGuest = async () => {
      const nm = guestName.trim();
      if (!nm) return;
      setBusy(true);
      try {
        const res = await call("POST", "/api/players", { name: nm });
        setGuestName("");
        if (res.newId && !draft.players.includes(res.newId)) setDraft({ ...draft, players: [...draft.players, res.newId] });
      } catch (e) { setError((e as Error).message); }
      setBusy(false);
    };
    return (
      <>
        <div className="card">
          <h2>Format</h2>
          <div className="row">
            {(Object.keys(FORMAT_LABEL) as Format[]).map((f) => (
              <button key={f} className={`chip ${draft.format === f ? "on" : ""}`} onClick={() => setDraft({ ...draft, format: f })}>
                {FORMAT_LABEL[f]}
              </button>
            ))}
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>
            {{
              singles: "2 players · best of 9 (add or end early as needed)",
              threeway: "3 players · 9 games, 3 against each opponent",
              doubles: "4 players · 9 games, partners rotate every game",
              custom: "Any number of players · pick who's on each side, game by game (mix singles and doubles)",
            }[draft.format]}
          </p>
        </div>

        <div className="card">
          <div className="row spread"><h2>Who&apos;s playing?</h2><span className="muted small">{n} picked</span></div>
          <div className="row">
            {regulars.map((p) => (
              <button key={p.id} className={`chip ${draft.players.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.name}</button>
            ))}
            {guestList.map((p) => (
              <button key={p.id} className={`chip guest ${draft.players.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.name}</button>
            ))}
          </div>
          <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); addGuest(); }}>
            <input type="text" placeholder="Add a guest player" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            <button className="btn ghost" disabled={busy || !guestName.trim()}>+ Guest</button>
          </form>
          {draft.format === "doubles" && n === 4 && (
            <p className="muted small">Game 1 is {name(draft.players[0])} & {name(draft.players[1])} v {name(draft.players[2])} & {name(draft.players[3])}, then partners rotate.</p>
          )}
        </div>

        <div className="row" style={{ marginBottom: 14 }}>
          <span className="muted small">Date</span>
          <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </div>
        <button className="btn primary block" disabled={!ok} onClick={() => setDraft({ ...draft, started: true, games: [], override: null })}>
          {ok ? "Start" : draft.format === "custom" ? "Pick at least 2 players" : `Pick ${NEEDED[draft.format]} players`}
        </button>
      </>
    );
  }

  /* --- playing --- */
  const i = draft.games.length;
  const last = draft.games[i - 1];
  const sides =
    draft.override ??
    plannedSides(draft.format, draft.players, i) ??
    (last ? { a: last.a, b: last.b } : { a: [draft.players[0]], b: [draft.players[1]] });
  const planned = PLANNED_COUNT[draft.format];
  const tally = sessionResult({ id: "", date: "", createdAt: "", format: draft.format, players: draft.players, games: draft.games });
  const sidesOk = sides.a.length >= 1 && sides.b.length >= 1;

  const record = (w: "a" | "b") => {
    if (!sidesOk) return;
    setDraft({ ...draft, games: [...draft.games, { a: sides.a, b: sides.b, w, ...(bagel ? { bagel: true } : {}) }], override: null });
    setBagel(false);
    setEditSides(false);
  };

  const cycle = (id: string) => {
    const a = sides.a.filter((p) => p !== id), b = sides.b.filter((p) => p !== id);
    if (sides.a.includes(id)) { if (b.length < 2) b.push(id); }
    else if (!sides.b.includes(id) && a.length < 2) a.push(id);
    setDraft({ ...draft, override: { a, b } });
  };

  const submit = async () => {
    setBusy(true);
    try {
      await call("POST", "/api/sessions", {
        session: { format: draft.format, date: draft.date, players: draft.players, games: draft.games },
      });
      setDraft(newDraft());
      done();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const label = (ids: string[]) => ids.map(name).join(" & ");

  return (
    <>
      <div className="card">
        <div className="row spread">
          <span className="badge">{FORMAT_LABEL[draft.format]}</span>
          <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </div>
        <div className="tally" style={{ marginTop: 12 }}>
          {tally.sorted.map(([id, w]) => <div key={id}>{name(id)}<b>{w}</b></div>)}
        </div>
      </div>

      <div className="card">
        <div className="row spread">
          <h2 style={{ margin: 0 }}>Game {i + 1}{planned ? ` of ${planned}` : ""}</h2>
          <button className="link small" onClick={() => setEditSides(!editSides)}>{editSides ? "Done" : "Change players"}</button>
        </div>
        {planned && i >= planned && <p className="muted small">That&apos;s the planned {planned}. Save below, or keep going for extra games.</p>}

        {editSides && (
          <div style={{ marginTop: 10 }}>
            <p className="muted small">Tap to cycle: off → <b style={{ color: "#6ea8ff" }}>left</b> → <b style={{ color: "#d08cf0" }}>right</b> (max 2 a side)</p>
            <div className="row">
              {draft.players.map((p) => (
                <button key={p} className={`chip ${sides.a.includes(p) ? "sideA" : sides.b.includes(p) ? "sideB" : ""}`} onClick={() => cycle(p)}>{name(p)}</button>
              ))}
            </div>
          </div>
        )}

        <div className="winBtns">
          <button className="winBtn" disabled={!sidesOk} onClick={() => record("a")}>{label(sides.a) || "?"}<small>tap if won</small></button>
          <span className="vs">v</span>
          <button className="winBtn" disabled={!sidesOk} onClick={() => record("b")}>{label(sides.b) || "?"}<small>tap if won</small></button>
        </div>
        <button className={`bagel ${bagel ? "on" : ""}`} onClick={() => setBagel(!bagel)}>
          🥯 {bagel ? "Bagel! (11–0) — now tap the winner" : "Was it a bagel? (11–0)"}
        </button>
      </div>

      {draft.games.length > 0 && (
        <div className="card">
          <h2>Games so far</h2>
          <ol className="games">
            {draft.games.map((g, k) => (
              <li key={k}>
                <span className="n">{k + 1}</span>
                <span><b>{label(winners(g))}</b> beat {label(losers(g))}{g.bagel ? " 🥯" : ""}</span>
                <button className="x" aria-label="Remove game" onClick={() => setDraft({ ...draft, games: draft.games.filter((_, j) => j !== k) })}>✕</button>
              </li>
            ))}
          </ol>
        </div>
      )}

      <button className="btn green block" disabled={busy || draft.games.length === 0} onClick={submit}>
        {busy ? "Saving…" : `Save session (${draft.games.length} game${draft.games.length === 1 ? "" : "s"})`}
      </button>
      <div style={{ textAlign: "center", marginTop: 10 }}>
        {confirmDiscard ? (
          <>
            <button className="link" onClick={() => { setDraft(newDraft()); setConfirmDiscard(false); }}>Yes, discard it</button>
            <button className="link" onClick={() => setConfirmDiscard(false)}>Keep it</button>
          </>
        ) : (
          <button className="link" onClick={() => setConfirmDiscard(true)}>Discard session</button>
        )}
      </div>
    </>
  );
}

/* ---------------- History ---------------- */

function HistoryTab(props: {
  data: Data; name: (id: string) => string; pin: string;
  call: (m: string, u: string, b: object) => Promise<Data>; setError: (e: string) => void;
}) {
  const { data, name, pin, call, setError } = props;
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const sessions = [...data.sessions].sort((x, y) => (y.date + y.createdAt).localeCompare(x.date + x.createdAt));

  if (!sessions.length) return <div className="card empty">No sessions yet. Log your first one from “+ Log games”.</div>;

  const del = async (s: Session) => {
    if (!pin) { setError("Enter the PIN on the Log tab first"); return; }
    try { await call("DELETE", `/api/sessions/${s.id}`, {}); setOpen(null); } catch (e) { setError((e as Error).message); }
    setConfirm(null);
  };

  return (
    <>
      {sessions.map((s) => {
        const r = sessionResult(s);
        const bagels = s.games.filter((g) => g.bagel).length;
        const isOpen = open === s.id;
        return (
          <div key={s.id} className="card session" onClick={() => setOpen(isOpen ? null : s.id)}>
            <div className="row spread">
              <span className="when">
                {new Date(s.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              </span>
              <span className="badge">{FORMAT_LABEL[s.format]}</span>
            </div>
            <div className="tally" style={{ marginTop: 10 }}>
              {r.sorted.map(([id, w]) => (
                <div key={id}>{id === r.winner && <span className="crown">👑 </span>}{name(id)}<b>{w}</b></div>
              ))}
            </div>
            {bagels > 0 && <p className="small" style={{ margin: "8px 0 0" }}>🥯 × {bagels}</p>}
            {isOpen && (
              <div style={{ marginTop: 12 }} onClick={(e) => e.stopPropagation()}>
                <ol className="games">
                  {s.games.map((g, k) => (
                    <li key={k}>
                      <span className="n">{k + 1}</span>
                      <span><b>{winners(g).map(name).join(" & ")}</b> beat {losers(g).map(name).join(" & ")}{g.bagel ? " 🥯" : ""}</span>
                    </li>
                  ))}
                </ol>
                <div style={{ textAlign: "right", marginTop: 8 }}>
                  {confirm === s.id ? (
                    <>
                      <button className="link" onClick={() => setConfirm(null)}>Cancel</button>
                      <button className="btn primary" onClick={() => del(s)}>Delete for good</button>
                    </>
                  ) : (
                    <button className="link small" onClick={() => setConfirm(s.id)}>Delete session</button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
