"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Format, Match } from "@/lib/types";
import { FORMAT_LABEL } from "@/lib/types";
import { formatsFor, matchups, sidesKey, type Sides } from "@/lib/stats";
import { today, useApp } from "@/components/app";

type Score = { sa: string; sb: string; ba: number; bb: number };
type Draft = {
  players: string[];
  format: Format | null; // null = default for the player count
  date: string;
  scores: Record<string, Score>;
  custom: Sides[];
  bagels: boolean;
};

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


export default function AddPage() {
  const { data: d, name, call, setError, flash } = useApp();
  const data = d!;
  const router = useRouter();
  const saved = () => { flash("Saved ✓"); router.push("/table"); };
  const [draft, setDraftState] = useState<Draft>(newDraft);
  const [guestName, setGuestName] = useState("");
  const [showGuest, setShowGuest] = useState(false);
  const [editGuests, setEditGuests] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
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
  const guests = data.players.filter((p) => p.guest && !p.hidden);

  const removeGuest = async (id: string) => {
    setBusy(true);
    try {
      await call("DELETE", `/api/players/${id}`);
      if (draft.players.includes(id)) setDraft({ ...draft, players: draft.players.filter((p) => p !== id) });
      flash("Guest removed");
      if (guests.length <= 1) setEditGuests(false);
    } catch (e) { setError((e as Error).message); }
    setRemoving(null);
    setBusy(false);
  };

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
          {guests.map((p) => editGuests ? (
            <button key={p.id} className={`chip guest remove ${removing === p.id ? "on" : ""}`} aria-label={`Remove ${p.name}`} onClick={() => setRemoving(p.id)}>✕ {p.name}</button>
          ) : (
            <button key={p.id} className={`chip guest ${draft.players.includes(p.id) ? "on" : ""}`} onClick={() => toggle(p.id)}>{p.name}</button>
          ))}
          {!showGuest && !editGuests && <button className="chip ghost" onClick={() => setShowGuest(true)}>+ Guest</button>}
        </div>
        {removing ? (
          <div className="confirmRow">
            <span>Remove <b>{name(removing)}</b>?{" "}
              <span className="muted small">{data.sessions.some((s) => s.players.includes(removing)) ? "Their past results stay in History." : "They haven't played yet."}</span>
            </span>
            <span className="row">
              <button className="btn ghost small" onClick={() => setRemoving(null)}>Cancel</button>
              <button className="btn primary small" disabled={busy} onClick={() => removeGuest(removing)}>Remove</button>
            </span>
          </div>
        ) : guests.length > 0 && !showGuest && (
          <button className="link small" style={{ marginTop: 8 }} onClick={() => setEditGuests(!editGuests)}>
            {editGuests ? "Done" : "Remove guests"}
          </button>
        )}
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

