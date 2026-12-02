"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Data, Format, Match, Session } from "@/lib/types";
import { FORMAT_LABEL } from "@/lib/types";
import { periodLabel, periodStart, range, shift, type Gran } from "@/lib/periods";
import StatsTab from "@/components/StatsTab";
import {
  champion, filterSessions, formatsFor, headToHead, matchups, partnerships, sessionResult, sidesKey, table,
  type Kind, type Sides,
} from "@/lib/stats";

type Tab = "add" | "table" | "stats" | "history";
type Score = { sa: string; sb: string; ba: number; bb: number };
type Draft = {
  players: string[];
  format: Format | null; // null = default for the player count
  date: string;
  scores: Record<string, Score>;
  custom: Sides[];
  bagels: boolean;
};

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time
const newDraft = (): Draft => ({ players: [], format: null, date: today(), scores: {}, custom: [], bagels: false });
const emptyScore: Score = { sa: "", sb: "", ba: 0, bb: 0 };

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

type Call = (m: string, u: string, b?: object) => Promise<Data & { newId?: string }>;

export default function Home() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("add");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/data", { cache: "no-store" })
      .then((r) => r.json())
      .then(setData)
      .catch(() => setError("Couldn't load results"));
  }, []);

  const name = useCallback((id: string) => data?.players.find((p) => p.id === id)?.name ?? id, [data]);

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

  const saved = () => {
    setTab("table");
    setToast("Saved ✓");
    setTimeout(() => setToast(""), 2000);
  };

  return (
    <div className="wrap">
      <header className="top">
        <h1>Lunchtime <span>TT</span></h1>
        <span className="muted small">{toast || (data ? `${data.sessions.length} sessions` : "Loading…")}</span>
      </header>
      {error && <div className="err">{error}</div>}
      {data && tab === "add" && <AddTab data={data} name={name} call={call} setError={setError} saved={saved} />}
      {data && tab === "table" && <TableTab data={data} name={name} />}
      {data && tab === "stats" && <StatsTab data={data} name={name} today={today()} />}
      {data && tab === "history" && <HistoryTab data={data} name={name} call={call} setError={setError} />}
      <nav className="tabs">
        <button className={tab === "add" ? "on" : ""} onClick={() => setTab("add")}>+ Add</button>
        <button className={tab === "table" ? "on" : ""} onClick={() => setTab("table")}>Table</button>
        <button className={tab === "stats" ? "on" : ""} onClick={() => setTab("stats")}>Stats</button>
        <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>History</button>
      </nav>
    </div>
  );
}

/* ---------------- Add ---------------- */

function AddTab({ data, name, call, setError, saved }: {
  data: Data; name: (id: string) => string; call: Call; setError: (e: string) => void; saved: () => void;
}) {
  const [draft, setDraftState] = useState<Draft>(newDraft);
  const [guestName, setGuestName] = useState("");
  const [showGuest, setShowGuest] = useState(false);
  const [builder, setBuilder] = useState<Sides | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const d = load<Draft>("tt-draft-v2", newDraft());
    setDraftState({ ...newDraft(), ...d, date: d.date || today() });
  }, []);
  const setDraft = (d: Draft) => { setDraftState(d); save("tt-draft-v2", d); };

  const n = draft.players.length;
  const options = formatsFor(n);
  const format: Format = draft.format && options.includes(draft.format) ? draft.format : options[0];
  const rows: Sides[] = format === "custom" ? draft.custom : matchups(format, draft.players);

  const scoreOf = (s: Sides) => draft.scores[sidesKey(s)] ?? emptyScore;
  const setScore = (s: Sides, patch: Partial<Score>) =>
    setDraft({ ...draft, scores: { ...draft.scores, [sidesKey(s)]: { ...scoreOf(s), ...patch } } });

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
      setShowGuest(false);
      if (res.newId && !draft.players.includes(res.newId)) setDraft({ ...draft, players: [...draft.players, res.newId] });
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  // A row counts once both scores are typed; half-typed rows block saving.
  const parsed = rows.map((s) => {
    const sc = scoreOf(s);
    const filled = sc.sa !== "" && sc.sb !== "";
    const half = (sc.sa !== "") !== (sc.sb !== "");
    const m: Match = { a: s.a, b: s.b, sa: Number(sc.sa), sb: Number(sc.sb), ...(sc.ba ? { ba: sc.ba } : {}), ...(sc.bb ? { bb: sc.bb } : {}) };
    return { filled: filled && m.sa + m.sb > 0, half, m };
  });
  const ready = parsed.filter((p) => p.filled).map((p) => p.m);
  const canSave = !busy && ready.length > 0 && !parsed.some((p) => p.half);

  const submit = async () => {
    setBusy(true);
    try {
      const used = [...new Set(ready.flatMap((m) => [...m.a, ...m.b]))];
      await call("POST", "/api/sessions", { session: { format, date: draft.date, players: used, matches: ready } });
      setDraft({ ...newDraft(), players: draft.players }); // keep the same group selected for next time
      saved();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  // Typing a digit 0 or 2–9 jumps to the next box; "1" waits in case it's 10+.
  const onScore = (s: Sides, side: "sa" | "sb", v: string, el: HTMLInputElement) => {
    const val = v.replace(/\D/g, "").slice(0, 2);
    setScore(s, { [side]: val });
    if (val.length === 1 && val !== "1") {
      const all = [...document.querySelectorAll<HTMLInputElement>("input[data-score]")];
      all[all.indexOf(el) + 1]?.focus();
    }
  };

  const label = (ids: string[]) => ids.map(name).join(" & ");
  const regulars = data.players.filter((p) => !p.guest);
  const guests = data.players.filter((p) => p.guest);

  const cycle = (id: string) => {
    if (!builder) return;
    const a = builder.a.filter((p) => p !== id), b = builder.b.filter((p) => p !== id);
    if (builder.a.includes(id)) { if (b.length < 2) b.push(id); }
    else if (!builder.b.includes(id) && a.length < 2) a.push(id);
    setBuilder({ a, b });
  };

  return (
    <>
      <div className="card">
        <div className="row spread">
          <h2>Who played?</h2>
          <input type="date" className="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        </div>
        <div className="row">
          {regulars.map((p) => (
            <button key={p.id} className={`chip big ${draft.players.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.name}</button>
          ))}
          {guests.map((p) => (
            <button key={p.id} className={`chip guest ${draft.players.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.name}</button>
          ))}
          {!showGuest && <button className="chip ghost" onClick={() => setShowGuest(true)}>+ Guest</button>}
        </div>
        {showGuest && (
          <form className="row" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); addGuest(); }}>
            <input type="text" autoFocus placeholder="Guest's name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            <button className="btn ghost" disabled={busy || !guestName.trim()}>Add</button>
          </form>
        )}
      </div>

      {n >= 2 && (
        <div className="card">
          {options.length > 1 && (
            <div className="seg" style={{ marginBottom: 12 }}>
              {options.map((f) => (
                <button key={f} className={format === f ? "on" : ""} onClick={() => setDraft({ ...draft, format: f })}>{FORMAT_LABEL[f]}</button>
              ))}
            </div>
          )}
          {rows.length > 1 && format !== "custom" && <p className="muted small" style={{ marginTop: 0 }}>Fill in the ones you played. Leave the rest blank.</p>}

          {rows.map((s) => {
            const sc = scoreOf(s);
            return (
              <div key={sidesKey(s)} className="scoreRow">
                <span className="side left">{label(s.a)}</span>
                <input data-score inputMode="numeric" enterKeyHint="next" className="score" value={sc.sa} placeholder="–"
                  onChange={(e) => onScore(s, "sa", e.target.value, e.target)} />
                <span className="dash">–</span>
                <input data-score inputMode="numeric" enterKeyHint="next" className="score" value={sc.sb} placeholder="–"
                  onChange={(e) => onScore(s, "sb", e.target.value, e.target)} />
                <span className="side right">{label(s.b)}</span>
                {format === "custom" && (
                  <button className="x" aria-label="Remove" onClick={() => setDraft({ ...draft, custom: draft.custom.filter((c) => sidesKey(c) !== sidesKey(s)) })}>✕</button>
                )}
                {draft.bagels && (
                  <div className="bagelRow">
                    <button className={`bagelBtn ${sc.ba ? "on" : ""}`} onClick={() => setScore(s, { ba: (sc.ba + 1) % 4 })}>🥯 {sc.ba}</button>
                    <button className={`bagelBtn ${sc.bb ? "on" : ""}`} onClick={() => setScore(s, { bb: (sc.bb + 1) % 4 })}>🥯 {sc.bb}</button>
                  </div>
                )}
              </div>
            );
          })}

          {format === "custom" && (
            builder ? (
              <div className="builder">
                <p className="muted small">Tap to put on the <b style={{ color: "#6ea8ff" }}>left</b>, tap again for <b style={{ color: "#d08cf0" }}>right</b> (max 2 a side)</p>
                <div className="row">
                  {draft.players.map((p) => (
                    <button key={p} className={`chip ${builder.a.includes(p) ? "sideA" : builder.b.includes(p) ? "sideB" : ""}`} onClick={() => cycle(p)}>{name(p)}</button>
                  ))}
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn ghost" onClick={() => setBuilder(null)}>Cancel</button>
                  <button className="btn primary" disabled={!builder.a.length || !builder.b.length || draft.custom.some((c) => sidesKey(c) === sidesKey(builder))}
                    onClick={() => { setDraft({ ...draft, custom: [...draft.custom, builder] }); setBuilder(null); }}>
                    Add {builder.a.length && builder.b.length ? `${label(builder.a)} v ${label(builder.b)}` : "match"}
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setBuilder({ a: [], b: [] })}>+ Add a match</button>
            )
          )}

          <button className="link small" style={{ marginTop: 8 }} onClick={() => setDraft({ ...draft, bagels: !draft.bagels })}>
            {draft.bagels ? "Hide bagels" : "🥯 Any bagels (11–0)?"}
          </button>
        </div>
      )}

      {n >= 2 ? (
        <button className="btn green block" disabled={!canSave} onClick={submit}>
          {busy ? "Saving…" : parsed.some((p) => p.half) ? "Finish the score" : "Save"}
        </button>
      ) : (
        <p className="muted" style={{ textAlign: "center" }}>Tap who played to enter the score.</p>
      )}
    </>
  );
}

/* ---------------- Table ---------------- */

function TableTab({ data, name }: { data: Data; name: (id: string) => string }) {
  const now = today();
  // Open on the period holding the most recent result, so the table isn't empty on a Monday.
  const anchor = data.sessions.map((s) => s.date).filter((d) => d <= now).sort().pop() ?? now;
  const [period, setPeriod] = useState<Gran | "all">("year");
  const [start, setStart] = useState(() => periodStart(anchor, "year"));
  const pick = (p: Gran | "all") => {
    setPeriod(p);
    if (p !== "all") setStart(periodStart(anchor, p));
  };
  const [kind, setKind] = useState<Kind>("all");
  const [guests, setGuests] = useState(false);
  const hasGuests = data.players.some((p) => p.guest);

  const sessions = useMemo(
    () => filterSessions(data, period === "all" ? null : range(start, period), guests),
    [data, period, start, guests]
  );
  const rows = useMemo(() => table(sessions, kind), [sessions, kind]);
  const h2h = useMemo(() => headToHead(sessions), [sessions]);
  const pairs = useMemo(() => partnerships(sessions), [sessions]);
  const h2hPlayers = rows.map((r) => r.id).filter((id) => h2h[id]);
  const champ = champion(table(sessions, "all"));
  const matchCount = sessions.reduce((n, s) => n + s.matches.length, 0);
  const dayCount = new Set(sessions.map((s) => s.date)).size;
  const when = period === "all" ? "" : period === "year" ? ` in ${start.slice(0, 4)}` : period === "month" ? " this month" : " this week";

  return (
    <>
      <div className="seg" style={{ marginBottom: 10 }}>
        {(["week", "month", "year", "all"] as const).map((p) => (
          <button key={p} className={period === p ? "on" : ""} onClick={() => pick(p)}>
            {{ week: "Week", month: "Month", year: "Season", all: "All time" }[p]}
          </button>
        ))}
      </div>
      {period !== "all" && (
        <div className="periodNav">
          <button aria-label="Previous" onClick={() => setStart(shift(start, period, -1))}>‹</button>
          <span>{period === "year" ? `${start.slice(0, 4)} season` : periodLabel(start, period)}</span>
          <button aria-label="Next" disabled={shift(start, period, 1) > now} onClick={() => setStart(shift(start, period, 1))}>›</button>
        </div>
      )}
      <div className="row spread" style={{ marginBottom: 12 }}>
        <span className="small muted">
          {matchCount ? `${matchCount} match${matchCount === 1 ? "" : "es"} · ${dayCount} day${dayCount === 1 ? "" : "s"}` : ""}
          {champ && <> · <span className="crown">👑</span> {name(champ.id)}</>}
        </span>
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
                    <span className="pos">{i + 1}</span>{name(r.id)}
                    <div className="form" title="Last 5 matches">{r.form.map((f, j) => <i key={j} className={f} />)}</div>
                  </td>
                  <td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                  <td className="muted">{r.gamesFor}–{r.gamesAgainst}</td>
                  <td className="pct">{Math.round(r.pct * 100)}</td>
                  <td>{r.bagelsFor}/{r.bagelsAgainst}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {kind !== "doubles" && h2hPlayers.length > 1 && (
        <div className="card h2h">
          <h2>Singles head-to-head (games)</h2>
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
                    return <td key={c} className={w > l ? "ahead" : ""}>{w + l ? `${w}–${l}` : ""}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {kind !== "singles" && pairs.length > 0 && (
        <div className="card">
          <h2>Doubles partnerships (games)</h2>
          <table className="t">
            <thead><tr><th>Pair</th><th>W</th><th>L</th><th>%</th></tr></thead>
            <tbody>
              {pairs.map((p) => (
                <tr key={p.pair.join()}>
                  <td className="name">{name(p.pair[0])} & {name(p.pair[1])}</td>
                  <td>{p.won}</td><td>{p.lost}</td>
                  <td className="pct">{Math.round((p.won / (p.won + p.lost)) * 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small" style={{ textAlign: "center" }}>
        Ranked by % of games won · 🥯 = 11–0 games given / taken
      </p>
    </>
  );
}

/* ---------------- History ---------------- */

function HistoryTab({ data, name, call, setError }: {
  data: Data; name: (id: string) => string; call: Call; setError: (e: string) => void;
}) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const sessions = [...data.sessions].sort((x, y) => (y.date + y.createdAt).localeCompare(x.date + x.createdAt));

  if (!sessions.length) return <div className="card empty">Nothing saved yet.</div>;

  const del = async (s: Session) => {
    try { await call("DELETE", `/api/sessions/${s.id}`); } catch (e) { setError((e as Error).message); }
    setConfirm(null);
  };
  const label = (ids: string[]) => ids.map(name).join(" & ");

  return (
    <>
      {sessions.map((s) => {
        const r = sessionResult(s);
        return (
          <div key={s.id} className="card">
            <div className="row spread">
              <span className="when">
                {new Date(s.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
              </span>
              <span className="badge">{FORMAT_LABEL[s.format]}</span>
            </div>
            <ul className="results">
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
                {r.sorted.map(([id, w]) => (
                  <div key={id}>{id === r.winner && <span className="crown">👑 </span>}{name(id)}<b>{w}</b></div>
                ))}
              </div>
            )}
            <div className="row spread" style={{ marginTop: 6 }}>
              <span />
              {confirm === s.id ? (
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
    </>
  );
}
