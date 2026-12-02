import type { Data, Format, Match, Session } from "./types";
import { between, periodStart, type Gran } from "./periods";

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

/** Sessions dated in [from, to) (either end optional), with guests stripped unless included. */
export function filterSessions(data: Data, span: { from?: string; to?: string } | null, includeGuests: boolean): Session[] {
  const guests = new Set(data.players.filter((p) => p.guest).map((p) => p.id));
  return data.sessions
    .filter((s) => !span || ((!span.from || s.date >= span.from) && (!span.to || s.date < span.to)))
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

/** Top of a table, or null when the top two can't be separated. */
export function champion(rows: Row[]): Row | null {
  const [a, b] = rows;
  if (!a || !a.played) return null;
  if (b && b.pct === a.pct && b.gamesFor === a.gamesFor) return null;
  return a;
}

export type PeriodStats = { start: string; rows: Row[]; matches: number; days: number; champ: Row | null };

/** Table for each period (keys from lastN), so trends can be charted week by week or month by month. */
export function byPeriod(sessions: Session[], g: Gran, starts: string[]): PeriodStats[] {
  const groups = new Map<string, Session[]>(starts.map((k) => [k, []]));
  for (const s of sessions) groups.get(periodStart(s.date, g))?.push(s);
  return starts.map((start) => {
    const ss = groups.get(start)!;
    const rows = table(ss, "all");
    return {
      start, rows, champ: champion(rows),
      matches: ss.reduce((n, s) => n + s.matches.length, 0),
      days: new Set(ss.map((s) => s.date)).size,
    };
  });
}

export type Records = {
  streak: { id: string; n: number } | null; // longest run of match wins
  current: { id: string; n: number; res: "W" | "L" }[]; // current run per player
  biggest: { m: Match; date: string } | null; // widest winning margin
  bestDay: { id: string; games: number; date: string } | null; // most games won in one day
  bagels: { id: string; n: number } | null; // most bagels given
  attendance: { id: string; days: number }[];
};

export function records(sessions: Session[]): Records {
  const run = new Map<string, { res: "W" | "L" | "D"; n: number }>();
  let streak: Records["streak"] = null, biggest: Records["biggest"] = null, bestDay: Records["bestDay"] = null;
  const bagels = new Map<string, number>();
  const days = new Map<string, Set<string>>();
  const dayGames = new Map<string, number>();
  for (const s of sessions)
    for (const m of s.matches) {
      const margin = Math.abs(m.sa - m.sb);
      if (margin && (!biggest || margin > Math.abs(biggest.m.sa - biggest.m.sb))) biggest = { m, date: s.date };
      for (const [side, f, ag, bg] of [[m.a, m.sa, m.sb, m.ba ?? 0], [m.b, m.sb, m.sa, m.bb ?? 0]] as const)
        for (const p of side) {
          const res = f > ag ? "W" : f < ag ? "L" : "D";
          const r = run.get(p);
          const n = r && r.res === res ? r.n + 1 : 1;
          run.set(p, { res, n });
          if (res === "W" && (!streak || n > streak.n)) streak = { id: p, n };
          bagels.set(p, (bagels.get(p) ?? 0) + bg);
          (days.get(p) ?? days.set(p, new Set()).get(p)!).add(s.date);
          const k = `${p}|${s.date}`;
          const g = (dayGames.get(k) ?? 0) + f;
          dayGames.set(k, g);
          if (!bestDay || g > bestDay.games) bestDay = { id: p, games: g, date: s.date };
        }
    }
  const topBagel = [...bagels].sort((a, b) => b[1] - a[1])[0];
  return {
    streak, biggest, bestDay,
    bagels: topBagel && topBagel[1] > 0 ? { id: topBagel[0], n: topBagel[1] } : null,
    current: [...run]
      .filter(([, r]) => r.res !== "D" && r.n > 1)
      .map(([id, r]) => ({ id, n: r.n, res: r.res as "W" | "L" }))
      .sort((a, b) => (a.res === b.res ? b.n - a.n : a.res === "W" ? -1 : 1)),
    attendance: [...days].map(([id, d]) => ({ id, days: d.size })).sort((a, b) => b.days - a.days),
  };
}

/**
 * Chart buckets for a span: months for a season or all time, weeks for a month.
 * A single week is too short to chart, so it gets null.
 */
export function trendBuckets(sessions: Session[], span: { from: string; to: string; g: Gran | "all" }, now: string) {
  if (span.g === "week") return null;
  if (span.g === "month") return { g: "week" as Gran, starts: between(span.from, span.to, "week").filter((s) => s <= now) };
  const first = sessions[0]?.date ?? now;
  const from = span.g === "all" ? first : span.from;
  const to = span.g === "all" || span.to > now ? now + "~" : span.to;
  return { g: "month" as Gran, starts: between(from, to, "month").slice(-24) };
}

/** Every match a player was in, newest first, from their side of the table. */
export function playerMatches(sessions: Session[], id: string) {
  const out: { date: string; m: Match; mine: string[]; theirs: string[]; f: number; ag: number; res: "W" | "D" | "L" }[] = [];
  for (const s of sessions)
    for (const m of s.matches) {
      const onA = m.a.includes(id), onB = m.b.includes(id);
      if (!onA && !onB) continue;
      const [mine, theirs, f, ag] = onA ? [m.a, m.b, m.sa, m.sb] : [m.b, m.a, m.sb, m.sa];
      out.push({ date: s.date, m, mine, theirs, f, ag, res: f > ag ? "W" : f < ag ? "L" : "D" });
    }
  return out.reverse();
}

/** A player's opponents (singles) and partners (doubles), by games. */
export function rivals(sessions: Session[], id: string) {
  const opp = new Map<string, { id: string; won: number; lost: number; matches: number }>();
  const par = new Map<string, { id: string; won: number; lost: number; matches: number }>();
  for (const x of playerMatches(sessions, id)) {
    if (!isDoubles(x.m)) {
      const o = x.theirs[0];
      const e = opp.get(o) ?? { id: o, won: 0, lost: 0, matches: 0 };
      e.won += x.f; e.lost += x.ag; e.matches++;
      opp.set(o, e);
    } else
      for (const p of x.mine)
        if (p !== id) {
          const e = par.get(p) ?? { id: p, won: 0, lost: 0, matches: 0 };
          e.won += x.f; e.lost += x.ag; e.matches++;
          par.set(p, e);
        }
  }
  const byShare = (a: { won: number; lost: number }, b: { won: number; lost: number }) =>
    b.won / (b.won + b.lost || 1) - a.won / (a.won + a.lost || 1);
  return { opponents: [...opp.values()].sort(byShare), partners: [...par.values()].sort(byShare) };
}

/** Current run of wins or losses for a list of results (newest first). */
export function currentRun(res: ("W" | "D" | "L")[]) {
  const first = res[0];
  if (!first || first === "D") return null;
  let n = 0;
  while (res[n] === first) n++;
  return { res: first, n };
}

/** Number of weeks and months a player finished top of, among those within the sessions given. */
export function titles(sessions: Session[], id: string) {
  const count = (g: Gran) => {
    const groups = new Map<string, Session[]>();
    for (const s of sessions) {
      const k = periodStart(s.date, g);
      groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    return [...groups.values()].filter((ss) => champion(table(ss, "all"))?.id === id).length;
  };
  return { weeks: count("week"), months: count("month") };
}
