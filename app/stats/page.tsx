"use client";

import Link from "next/link";
import { useMemo } from "react";
import { byPeriod, champion, filterSessions, records, table } from "@/lib/stats";
import { periodStart, range, shift } from "@/lib/periods";
import { pct, today, useApp, useGuests } from "@/components/app";

export default function StatsPage() {
  const { data: d, name } = useApp();
  const data = d!;
  const [guests, guestBox] = useGuests();
  const now = today();
  const all = useMemo(() => filterSessions(data, null, guests), [data, guests]);

  const games = all.reduce((n, s) => n + s.matches.reduce((k, m) => k + m.sa + m.sb, 0), 0);
  const matches = all.reduce((n, s) => n + s.matches.length, 0);
  const days = new Set(all.map((s) => s.date)).size;
  const bagels = all.reduce((n, s) => n + s.matches.reduce((k, m) => k + (m.ba ?? 0) + (m.bb ?? 0), 0), 0);

  const leader = (g: "week" | "month") => {
    const span = range(periodStart(now, g), g);
    const rows = table(all.filter((s) => s.date >= span.from && s.date < span.to), "all");
    return { champ: champion(rows), played: rows.length > 0 };
  };
  const wk = leader("week"), mo = leader("month");
  const allTime = { champ: champion(table(all, "all")), played: all.length > 0 };

  const thisMonth = periodStart(now, "month");
  const [last, cur] = byPeriod(all, "month", [shift(thisMonth, "month", -1), thisMonth]);
  const weeks = byPeriod(all, "week", Array.from({ length: 12 }, (_, i) => shift(periodStart(now, "week"), "week", i - 11)));
  const weekTitles = new Map<string, number>();
  for (const w of weeks) if (w.champ) weekTitles.set(w.champ.id, (weekTitles.get(w.champ.id) ?? 0) + 1);
  const topTitle = [...weekTitles].sort((a, b) => b[1] - a[1])[0];
  const rec = records(all);

  const menu: [string, string, string][] = [
    ["/stats/trend", "Win % over time", mo.champ ? `${name(mo.champ.id)} leads this month on ${pct(mo.champ.pct)}%` : "How everyone's share of games is moving"],
    ["/stats/activity", "Matches played", `${cur.matches} this month · ${last.matches} last month`],
    ["/stats/champions", "Player of the week / month", topTitle ? `${name(topTitle[0])} has topped ${topTitle[1]} of the last 12 weeks` : "Who finished top each week and month"],
    ["/stats/records", "Records", rec.streak ? `${name(rec.streak.id)} holds the longest winning run (${rec.streak.n})` : "All-time bests"],
  ];

  return (
    <>
      {guestBox && <div className="row" style={{ justifyContent: "flex-end", marginBottom: 8 }}>{guestBox}</div>}
      <div className="tiles">
        <div><b>{matches}</b><span>matches</span></div>
        <div><b>{games}</b><span>games</span></div>
        <div><b>{days}</b><span>days played</span></div>
        <div><b>{bagels}</b><span>bagels 🥯</span></div>
      </div>

      <div className="leaders">
        {([["This week", wk], ["This month", mo], ["All time", allTime]] as const).map(([label, { champ: r, played }]) => (
          <Link key={label} href={r ? `/players/${r.id}` : "/table"}>
            <span className="muted small">{label}</span>
            <b>{r ? <>👑 {name(r.id)}</> : played ? "Tied" : "–"}</b>
            <span className="muted small">{r ? `${pct(r.pct)}% of games` : played ? "Level at the top" : "No games yet"}</span>
          </Link>
        ))}
      </div>

      <nav className="menu">
        {menu.map(([href, title, sub]) => (
          <Link key={href} href={href}>
            <div><b>{title}</b><span className="muted small">{sub}</span></div>
            <span className="chev">›</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
