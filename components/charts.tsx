"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Categorical slots, fixed order. The hex values live in globals.css (--s1…--s8) so light and dark
 * each get their own validated steps; players past the 8th slot share one neutral.
 */
export const SERIES = Array.from({ length: 8 }, (_, i) => `var(--s${i + 1})`);
export const OVERFLOW = "var(--s-other)";

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const H = 210;
const M = { l: 34, r: 12, t: 12, b: 26 };

/** Nearest period index to a pointer x. */
function indexAt(e: React.PointerEvent, n: number, x0: number, iw: number) {
  const box = (e.currentTarget as SVGElement).getBoundingClientRect();
  const px = e.clientX - box.left - x0;
  return Math.max(0, Math.min(n - 1, Math.round(n < 2 ? 0 : (px / iw) * (n - 1))));
}

function Axis({ labels, x, w }: { labels: string[]; x: (i: number) => number; w: number }) {
  const step = Math.max(1, Math.ceil((labels.length * 46) / Math.max(1, w - M.l - M.r)));
  return (
    <>
      {labels.map((l, i) =>
        (labels.length - 1 - i) % step === 0 ? (
          <text key={i} x={x(i)} y={H - 8} className="axis" textAnchor="middle">{l}</text>
        ) : null
      )}
    </>
  );
}

function Tip({ x, w, children }: { x: number; w: number; children: ReactNode }) {
  const left = x > w / 2;
  return (
    <div className="tip" style={left ? { right: w - x + 10 } : { left: x + 10 }}>
      {children}
    </div>
  );
}

export type Series = { id: string; name: string; color: string; values: (number | null)[] };

/** Percent (0–100) lines with gaps where a series has no value. */
export function LineChart({ labels, series, unit = "%" }: { labels: string[]; series: Series[]; unit?: string }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const direct = series.length <= 4;
  const right = direct ? 58 : M.r;
  const iw = Math.max(1, w - M.l - right), ih = H - M.t - M.b;
  const n = labels.length;
  const x = (i: number) => M.l + (n < 2 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => M.t + ih * (1 - v / 100);

  // End labels, nudged apart so they don't collide.
  const ends = direct
    ? series
        .map((s) => {
          const i = s.values.map((v, j) => (v == null ? -1 : j)).filter((j) => j >= 0).pop();
          return i == null ? null : { s, y: y(s.values[i]!) };
        })
        .filter((e): e is { s: Series; y: number } => !!e)
        .sort((a, b) => a.y - b.y)
    : [];
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);

  return (
    <div className="chart" ref={ref}>
      {w > 0 && (
        <svg width={w} height={H} onPointerMove={(e) => setHover(indexAt(e, n, M.l, iw))} onPointerLeave={() => setHover(null)}>
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={M.l} x2={M.l + iw} y1={y(v)} y2={y(v)} className={v === 50 ? "grid mid" : "grid"} />
              <text x={M.l - 6} y={y(v) + 4} className="axis" textAnchor="end">{v}</text>
            </g>
          ))}
          <Axis labels={labels} x={x} w={w} />
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={M.t} y2={M.t + ih} className="cross" />}
          {series.map((s) => {
            const segs: string[] = [];
            let cur = "";
            s.values.forEach((v, i) => {
              if (v == null) { if (cur) segs.push(cur); cur = ""; return; }
              cur += `${cur ? "L" : "M"}${x(i)},${y(v)}`;
            });
            if (cur) segs.push(cur);
            return (
              <g key={s.id}>
                {segs.map((d, i) => <path key={i} d={d} fill="none" style={{ stroke: s.color }} strokeWidth={2} strokeLinejoin="round" />)}
                {s.values.map((v, i) =>
                  v == null ? null : (
                    <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} style={{ fill: s.color, stroke: "var(--panel)" }} strokeWidth={2} />
                  )
                )}
              </g>
            );
          })}
          {ends.map((e) => (
            <text key={e.s.id} x={M.l + iw + 8} y={e.y + 4} className="endLabel">{e.s.name}</text>
          ))}
        </svg>
      )}
      {hover != null && (
        <Tip x={x(hover)} w={w}>
          <b>{labels[hover]}</b>
          {series
            .filter((s) => s.values[hover] != null)
            .sort((a, b) => b.values[hover]! - a.values[hover]!)
            .map((s) => (
              <div key={s.id} className="tipRow">
                <i style={{ background: s.color }} />{s.name}<span>{Math.round(s.values[hover]!)}{unit}</span>
              </div>
            ))}
          {series.every((s) => s.values[hover] == null) && <div className="muted">No games</div>}
        </Tip>
      )}
    </div>
  );
}

/** Single-series bars, e.g. matches played per week. */
export function BarChart({ labels, values, color = SERIES[0], unit }: { labels: string[]; values: number[]; color?: string; unit: string }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const iw = Math.max(1, w - M.l - M.r), ih = H - M.t - M.b;
  const n = labels.length;
  const slot = iw / Math.max(1, n);
  const bw = Math.max(4, Math.min(28, slot - 6));
  const max = Math.max(4, ...values);
  const top = Math.ceil(max / 4) * 4;
  const x = (i: number) => M.l + slot * (i + 0.5);
  const y = (v: number) => M.t + ih * (1 - v / top);
  const base = y(0);

  return (
    <div className="chart" ref={ref}>
      {w > 0 && (
        <svg width={w} height={H}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setHover(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - box.left - M.l) / slot))));
          }}
          onPointerLeave={() => setHover(null)}>
          {[0, top / 4, top / 2, (3 * top) / 4, top].map((v) => (
            <g key={v}>
              <line x1={M.l} x2={M.l + iw} y1={y(v)} y2={y(v)} className="grid" />
              <text x={M.l - 6} y={y(v) + 4} className="axis" textAnchor="end">{v}</text>
            </g>
          ))}
          <Axis labels={labels} x={x} w={w} />
          {hover != null && <rect x={x(hover) - slot / 2} y={M.t} width={slot} height={ih} className="band" />}
          {values.map((v, i) => {
            if (!v) return null;
            const h = base - y(v), r = Math.min(4, h, bw / 2), l = x(i) - bw / 2;
            return (
              <path key={i} style={{ fill: color }}
                d={`M${l},${base}V${base - h + r}Q${l},${base - h} ${l + r},${base - h}H${l + bw - r}Q${l + bw},${base - h} ${l + bw},${base - h + r}V${base}Z`} />
            );
          })}
        </svg>
      )}
      {hover != null && (
        <Tip x={x(hover)} w={w}>
          <b>{labels[hover]}</b>
          <div>{values[hover]} {unit}</div>
        </Tip>
      )}
    </div>
  );
}
