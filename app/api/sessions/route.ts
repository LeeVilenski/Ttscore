import { NextResponse } from "next/server";
import { updateData } from "@/lib/store";
import type { Format, Match, Session } from "@/lib/types";

const FORMATS: Format[] = ["singles", "threeway", "doubles", "custom"];
const score = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99;
const bagels = (n: unknown) => n === undefined || score(n);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const s = body?.session;
  const matches: Match[] = Array.isArray(s?.matches) ? s.matches : [];
  const valid =
    s &&
    FORMATS.includes(s.format) &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
    Array.isArray(s.players) &&
    matches.length > 0 &&
    matches.every(
      (m) =>
        Array.isArray(m.a) && Array.isArray(m.b) && m.a.length >= 1 && m.b.length >= 1 &&
        m.a.length <= 2 && m.b.length <= 2 && score(m.sa) && score(m.sb) && m.sa + m.sb > 0 &&
        bagels(m.ba) && bagels(m.bb) && [...m.a, ...m.b].every((p) => s.players.includes(p))
    );
  if (!valid) return NextResponse.json({ error: "Those scores don't look right" }, { status: 400 });

  const session: Session = {
    id: crypto.randomUUID(),
    date: s.date,
    format: s.format,
    players: s.players,
    matches: matches.map((m) => ({
      a: m.a, b: m.b, sa: m.sa, sb: m.sb,
      ...(m.ba ? { ba: m.ba } : {}),
      ...(m.bb ? { bb: m.bb } : {}),
    })),
    createdAt: new Date().toISOString(),
  };

  try {
    const data = await updateData((d) => {
      const known = new Set(d.players.map((p) => p.id));
      if (!session.players.every((p) => known.has(p))) throw new Error("Unknown player");
      d.sessions.push(session);
    });
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
