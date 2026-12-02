import type { Data, Format, Match, Session } from "./types";

export type Sides = { a: string[]; b: string[] };

/** Which formats make sense for a number of players; the first is the default. */
export function formatsFor(n: number): Format[] {
  if (n === 2) return ["singles", "custom"];
  if (n === 3) return ["threeway", "custom"];
  if (n === 4) return ["doubles", "singles", "custom"];
  return ["custom"];
}

/** Matchups to score for a quick format. Singles with 3+ players lists every pairing. */
export function matchups(format: Format, p: string[]): Sides[] {
  if (format === "singles" || format === "threeway") {
    const out: Sides[] = [];
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) out.push({ a: [p[i]], b: [p[j]] });
    return out;
  }
  if (format === "doubles" && p.length === 4) {
    return [
      { a: [p[0], p[1]], b: [p[2], p[3]] },
      { a: [p[0], p[2]], b: [p[1], p[3]] },
      { a: [p[0], p[3]], b: [p[1], p[2]] },
    ];
  }
  return [];
}

export const sidesKey = (s: Sides) => `${s.a.join("+")}|${s.b.join("+")}`;
export const isDoubles = (m: Match) => m.a.length > 1 || m.b.length > 1;

/** Games won per player across a session, and the outright winner (null if tied). */
export function sessionResult(s: Pick<Session, "players" | "matches">) {
  const won: Record<string, number> = Object.fromEntries(s.players.map((p) => [p, 0]));
  for (const m of s.matches) {
    for (const p of m.a) won[p] = (won[p] ?? 0) + m.sa;
    for (const p of m.b) won[p] = (won[p] ?? 0) + m.sb;
  }
  const sorted = Object.entries(won).sort((x, y) => y[1] - x[1]);
  const top = sorted[0];
  const winner = top && (sorted.length < 2 || sorted[1][1] < top[1]) ? top[0] : null;
  return { won, sorted, winner };
}

export type Row = {
  id: string;
  played: number; // matches
  won: number;
  drawn: number;
  lost: number;
  gamesFor: number;
  gamesAgainst: number;
  pct: number; // share of games won
  bagelsFor: number;
  bagelsAgainst: number;
  form: ("W" | "D" | "L")[]; // most recent last
};

export type Kind = "all" | "singles" | "doubles";

export function filterSessions(data: Data, season: string, includeGuests: boolean): Session[] {
  const guests = new Set(data.players.filter((p) => p.guest).map((p) => p.id));
  return data.sessions
    .filter((s) => season === "all" || s.date.startsWith(season))
    .map((s) =>
      includeGuests
        ? s
        : {
            ...s,
            players: s.players.filter((p) => !guests.has(p)),
            matches: s.matches.filter((m) => ![...m.a, ...m.b].some((p) => guests.has(p))),
          }
    )
    .filter((s) => s.matches.length > 0)
    .sort((x, y) => (x.date + x.createdAt).localeCompare(y.date + y.createdAt));
}

export function table(sessions: Session[], kind: Kind): Row[] {
  const rows = new Map<string, Row>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { id, played: 0, won: 0, drawn: 0, lost: 0, gamesFor: 0, gamesAgainst: 0, pct: 0, bagelsFor: 0, bagelsAgainst: 0, form: [] };
      rows.set(id, r);
    }
    return r;
  };
  for (const s of sessions)
    for (const m of s.matches) {
      if (kind !== "all" && (kind === "doubles") !== isDoubles(m)) continue;
      const sides: [string[], number, number, number, number][] = [
        [m.a, m.sa, m.sb, m.ba ?? 0, m.bb ?? 0],
        [m.b, m.sb, m.sa, m.bb ?? 0, m.ba ?? 0],
      ];
      for (const [players, f, ag, bf, ba] of sides)
        for (const p of players) {
          const r = row(p);
          const res = f > ag ? "W" : f < ag ? "L" : "D";
          r.played++;
          if (res === "W") r.won++; else if (res === "L") r.lost++; else r.drawn++;
          r.gamesFor += f; r.gamesAgainst += ag;
          r.bagelsFor += bf; r.bagelsAgainst += ba;
          r.form.push(res);
        }
    }
  return [...rows.values()]
    .map((r) => {
      const g = r.gamesFor + r.gamesAgainst;
      return { ...r, pct: g ? r.gamesFor / g : 0, form: r.form.slice(-5) };
    })
    .sort((x, y) => y.pct - x.pct || y.gamesFor - x.gamesFor);
}

/** Singles head-to-head games: h2h[a][b] = games a has won against b. */
export function headToHead(sessions: Session[]) {
  const h: Record<string, Record<string, number>> = {};
  const add = (w: string, l: string, n: number) => {
    h[w] ??= {};
    h[w][l] = (h[w][l] ?? 0) + n;
  };
  for (const s of sessions)
    for (const m of s.matches) {
      if (isDoubles(m)) continue;
      add(m.a[0], m.b[0], m.sa);
      add(m.b[0], m.a[0], m.sb);
    }
  return h;
}

/** Doubles partnerships by games won and lost. */
export function partnerships(sessions: Session[]) {
  const map = new Map<string, { pair: [string, string]; won: number; lost: number }>();
  for (const s of sessions)
    for (const m of s.matches) {
      if (m.a.length !== 2 || m.b.length !== 2) continue;
      for (const [side, f, ag] of [[m.a, m.sa, m.sb], [m.b, m.sb, m.sa]] as const) {
        const pair = [...side].sort() as [string, string];
        const key = pair.join("|");
        const e = map.get(key) ?? { pair, won: 0, lost: 0 };
        e.won += f; e.lost += ag;
        map.set(key, e);
      }
    }
  return [...map.values()]
    .filter((e) => e.won + e.lost > 0)
    .sort((x, y) => y.won / (y.won + y.lost) - x.won / (x.won + x.lost) || y.won - x.won);
}
