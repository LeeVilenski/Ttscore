/** Calendar periods keyed by their first day (YYYY-MM-DD). Weeks start on Monday. */
export type Gran = "week" | "month" | "year";

const at = (s: string) => new Date(s + "T00:00:00Z");
const iso = (x: Date) => x.toISOString().slice(0, 10);

export function periodStart(date: string, g: Gran): string {
  if (g === "year") return date.slice(0, 4) + "-01-01";
  if (g === "month") return date.slice(0, 7) + "-01";
  const x = at(date);
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return iso(x);
}

export function shift(start: string, g: Gran, n: number): string {
  const x = at(start);
  if (g === "week") x.setUTCDate(x.getUTCDate() + 7 * n);
  else if (g === "month") x.setUTCMonth(x.getUTCMonth() + n);
  else x.setUTCFullYear(x.getUTCFullYear() + n);
  return iso(x);
}

/** Dates in [from, to). */
export const range = (start: string, g: Gran) => ({ from: start, to: shift(start, g, 1) });

const fmt = (s: string, o: Intl.DateTimeFormatOptions) => at(s).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });

/** Long label for headings, e.g. "30 Nov – 6 Dec 2026", "November 2026", "2026". */
export function periodLabel(start: string, g: Gran): string {
  if (g === "year") return start.slice(0, 4);
  if (g === "month") return fmt(start, { month: "long", year: "numeric" });
  const end = shift(start, "week", 1);
  const last = iso(new Date(at(end).getTime() - 86400000));
  return `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(last, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Short label for chart axes, e.g. "30 Nov", "Nov", "Jan 27". */
export function shortLabel(start: string, g: Gran): string {
  if (g === "year") return start.slice(0, 4);
  if (g === "month") return start.slice(5, 7) === "01" ? fmt(start, { month: "short", year: "2-digit" }) : fmt(start, { month: "short" });
  return fmt(start, { day: "numeric", month: "short" });
}

/** The n periods ending with the one containing `date`, oldest first. */
export function lastN(date: string, g: Gran, n: number): string[] {
  const end = periodStart(date, g);
  return Array.from({ length: n }, (_, i) => shift(end, g, i - n + 1));
}

/** Starts of every g-period overlapping [from, to), oldest first. */
export function between(from: string, to: string, g: Gran): string[] {
  const out: string[] = [];
  for (let s = periodStart(from, g); s < to; s = shift(s, g, 1)) out.push(s);
  return out;
}
