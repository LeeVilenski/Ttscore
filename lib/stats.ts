import type { Data, Format, Game, Session } from "./types";

/** Planned games for the quick formats. Extra games keep cycling the same rotation. */
export function plannedSides(format: Format, players: string[], i: number): { a: string[]; b: string[] } | null {
  const p = players;
  if (format === "singles" && p.length === 2) return { a: [p[0]], b: [p[1]] };
  if (format === "threeway" && p.length === 3) {
    const pairs: [number, number][] = [[0, 1], [0, 2], [1, 2]];
    const [x, y] = pairs[i % 3];
    return { a: [p[x]], b: [p[y]] };
  }
  if (format === "doubles" && p.length === 4) {
    const splits: [number[], number[]][] = [
      [[0, 1], [2, 3]],
      [[0, 2], [1, 3]],
      [[0, 3], [1, 2]],
    ];
    const [x, y] = splits[i % 3];
    return { a: x.map((k) => p[k]), b: y.map((k) => p[k]) };
  }
  return null;
}

export const PLANNED_COUNT: Record<Format, number | null> = {
  singles: 9,
  threeway: 9,
  doubles: 9,
  custom: null,
};

export const winners = (g: Game) => (g.w === "a" ? g.a : g.b);
export const losers = (g: Game) => (g.w === "a" ? g.b : g.a);
export const isDoubles = (g: Game) => g.a.length > 1 || g.b.length > 1;

/** Games won per player in a session, and the outright winner (null if tied). */
export function sessionResult(s: Session) {
  const won: Record<string, number> = Object.fromEntries(s.players.map((p) => [p, 0]));
  const bagels: Record<string, number> = {};
  for (const g of s.games) {
    for (const p of winners(g)) {
      won[p] = (won[p] ?? 0) + 1;
      if (g.bagel) bagels[p] = (bagels[p] ?? 0) + 1;
    }
  }
  const sorted = Object.entries(won).sort((x, y) => y[1] - x[1]);
  const top = sorted[0];
  const winner = top && (sorted.length < 2 || sorted[1][1] < top[1]) ? top[0] : null;
  return { won, sorted, winner, bagels };
}

export type Row = {
  id: string;
  played: number;
  won: number;
  lost: number;
  pct: number;
  bagelsFor: number;
  bagelsAgainst: number;
  sessions: number;
  sessionWins: number;
  form: ("W" | "L")[]; // most recent last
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
            games: s.games.filter((g) => ![...g.a, ...g.b].some((p) => guests.has(p))),
          }
    )
    .filter((s) => s.games.length > 0)
    .sort((x, y) => (x.date + x.createdAt).localeCompare(y.date + y.createdAt));
}

export function table(sessions: Session[], kind: Kind): Row[] {
  const rows = new Map<string, Row>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { id, played: 0, won: 0, lost: 0, pct: 0, bagelsFor: 0, bagelsAgainst: 0, sessions: 0, sessionWins: 0, form: [] };
      rows.set(id, r);
    }
    return r;
  };
  for (const s of sessions) {
    const games = s.games.filter((g) => kind === "all" || (kind === "doubles") === isDoubles(g));
    if (!games.length) continue;
    const inSession = new Set<string>();
    for (const g of games) {
      for (const p of winners(g)) {
        const r = row(p);
        r.played++; r.won++; r.form.push("W");
        if (g.bagel) r.bagelsFor++;
        inSession.add(p);
      }
      for (const p of losers(g)) {
        const r = row(p);
        r.played++; r.lost++; r.form.push("L");
        if (g.bagel) r.bagelsAgainst++;
        inSession.add(p);
      }
    }
    const res = sessionResult({ ...s, games });
    for (const p of inSession) row(p).sessions++;
    if (res.winner) row(res.winner).sessionWins++;
  }
  return [...rows.values()]
    .map((r) => ({ ...r, pct: r.played ? r.won / r.played : 0, form: r.form.slice(-5) }))
    .sort((x, y) => y.pct - x.pct || y.won - x.won);
}

/** Singles head-to-head: h2h[a][b] = games a has won against b. */
export function headToHead(sessions: Session[]) {
  const h: Record<string, Record<string, number>> = {};
  for (const s of sessions)
    for (const g of s.games) {
      if (isDoubles(g)) continue;
      const w = winners(g)[0], l = losers(g)[0];
      h[w] ??= {};
      h[w][l] = (h[w][l] ?? 0) + 1;
    }
  return h;
}

export function partnerships(sessions: Session[]) {
  const m = new Map<string, { pair: [string, string]; won: number; lost: number }>();
  for (const s of sessions)
    for (const g of s.games) {
      if (g.a.length !== 2 || g.b.length !== 2) continue;
      for (const side of ["a", "b"] as const) {
        const pair = [...g[side]].sort() as [string, string];
        const key = pair.join("|");
        const e = m.get(key) ?? { pair, won: 0, lost: 0 };
        if (g.w === side) e.won++; else e.lost++;
        m.set(key, e);
      }
    }
  return [...m.values()].sort((x, y) => y.won / (y.won + y.lost) - x.won / (x.won + x.lost) || y.won - x.won);
}
