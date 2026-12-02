"use client";

import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { filterSessions, isDoubles, playerMatches, trendBuckets } from "@/lib/stats";
import { periodStart, shortLabel } from "@/lib/periods";
import { LineChart } from "@/components/charts";
import { Back, PeriodPicker, dayLabel, pct, today, useApp, usePeriod } from "@/components/app";

export default function VsPage() {
  const { id, other } = useParams<{ id: string; other: string }>();
  const { data: d, name, color } = useApp();
  const data = d!;
  const p = usePeriod("vs", "all");
  const [more, setMore] = useState(false);
  const now = today();

  // Guests are always included here: you've asked about these two specifically.
  const everyone = useMemo(() => filterSessions(data, null, true), [data]);
  const sessions = useMemo(() => filterSessions(data, p.span, true), [data, p.key]);
  const against = (ss: typeof everyone) => playerMatches(ss, id).filter((x) => x.theirs.includes(other));
  const all = useMemo(() => against(sessions), [sessions, id, other]);
  const singles = all.filter((x) => !isDoubles(x.m));
  const doubles = all.filter((x) => isDoubles(x.m));

  const sum = (xs: typeof all) => xs.reduce((t, x) => ({ f: t.f + x.f, ag: t.ag + x.ag, w: t.w + (x.res === "W" ? 1 : 0), l: t.l + (x.res === "L" ? 1 : 0) }), { f: 0, ag: 0, w: 0, l: 0 });
  const s = sum(singles), dd = sum(doubles);

  const buckets = trendBuckets(everyone, { ...(p.span ?? { from: "", to: "" }), g: p.period }, now);
  const trend = useMemo(() => {
    if (!buckets || buckets.starts.length < 2) return null;
    const ms = against(everyone).filter((x) => !isDoubles(x.m));
    const per = new Map<string, { f: number; ag: number }>();
    for (const x of ms) {
      const k = periodStart(x.date, buckets.g);
      const e = per.get(k) ?? { f: 0, ag: 0 };
      e.f += x.f; e.ag += x.ag; per.set(k, e);
    }
    const values = buckets.starts.map((k) => { const e = per.get(k); return e && e.f + e.ag ? (e.f / (e.f + e.ag)) * 100 : null; });
    return values.filter((v) => v != null).length >= 2 ? { labels: buckets.starts.map((k) => shortLabel(k, buckets.g)), values, g: buckets.g } : null;
  }, [everyone, buckets?.g, buckets?.starts.join(), id, other]);

  const label = (ids: string[]) => ids.map(name).join(" & ");

  return (
    <>
      <div style={{ marginBottom: 6 }}><Back href={`/players/${id}`}>{name(id)}</Back></div>
      <PeriodPicker p={p} allFirst />

      <div className="card vsHead">
        <div><i className="dot" style={{ background: color(id) }} /><b>{name(id)}</b></div>
        <div className="vsScore">{s.f}<span>–</span>{s.ag}</div>
        <div style={{ justifyContent: "flex-end" }}><b>{name(other)}</b><i className="dot" style={{ background: color(other) }} /></div>
        <p className="muted small">
          {singles.length
            ? `Singles games · ${s.w}–${s.l} in matches · ${name(id)} wins ${pct(s.f / (s.f + s.ag || 1))}% of games`
            : `No singles${p.period === "all" ? "" : ` in ${p.label}`}`}
        </p>
        {s.f + s.ag > 0 && (
          <div className="share" aria-hidden>
            <i style={{ width: `${(s.f / (s.f + s.ag)) * 100}%`, background: color(id) }} />
            <i style={{ flex: 1, background: color(other) }} />
          </div>
        )}
      </div>

      {trend && (
        <div className="card">
          <h2>{name(id)}&apos;s share by {trend.g}</h2>
          <LineChart labels={trend.labels} series={[{ id, name: name(id), color: color(id), values: trend.values }]} />
        </div>
      )}

      {all.length > 0 && (
        <div className="card">
          <h2>Every match{p.period === "all" ? "" : ` · ${p.label}`}</h2>
          {doubles.length > 0 && <p className="muted small" style={{ marginTop: 0 }}>Including {doubles.length} doubles match{doubles.length === 1 ? "" : "es"} on opposite sides ({dd.f}–{dd.ag} in games).</p>}
          <ul className="results">
            {(more ? all : all.slice(0, 10)).map((x, i) => (
              <li key={i}>
                <span className="muted small" style={{ minWidth: 74 }}>{dayLabel(x.date)}</span>
                <i className={`res ${x.res}`}>{x.res}</i>
                <b>{x.f}–{x.ag}</b>
                {isDoubles(x.m) && <span className="small muted">{label(x.mine)} v {label(x.theirs)}</span>}
              </li>
            ))}
          </ul>
          {all.length > 10 && !more && <button className="link small" onClick={() => setMore(true)}>Show all {all.length}</button>}
        </div>
      )}
    </>
  );
}
