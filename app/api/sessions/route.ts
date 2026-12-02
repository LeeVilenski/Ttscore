import { NextResponse } from "next/server";
import { checkPin, updateData } from "@/lib/store";
import type { Format, Game, Session } from "@/lib/types";

const FORMATS: Format[] = ["singles", "threeway", "doubles", "custom"];

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!checkPin(body?.pin)) return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });

  const s = body?.session;
  const games: Game[] = Array.isArray(s?.games) ? s.games : [];
  const valid =
    s &&
    FORMATS.includes(s.format) &&
    /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
    Array.isArray(s.players) &&
    games.length > 0 &&
    games.every(
      (g) =>
        Array.isArray(g.a) && Array.isArray(g.b) && g.a.length >= 1 && g.b.length >= 1 &&
        g.a.length <= 2 && g.b.length <= 2 && (g.w === "a" || g.w === "b") &&
        [...g.a, ...g.b].every((p) => s.players.includes(p))
    );
  if (!valid) return NextResponse.json({ error: "Invalid session" }, { status: 400 });

  const session: Session = {
    id: crypto.randomUUID(),
    date: s.date,
    format: s.format,
    players: s.players,
    games: games.map((g) => ({ a: g.a, b: g.b, w: g.w, ...(g.bagel ? { bagel: true } : {}) })),
    createdAt: new Date().toISOString(),
  };

  const data = await updateData((d) => {
    const known = new Set(d.players.map((p) => p.id));
    if (!session.players.every((p) => known.has(p))) throw new Error("Unknown player");
    d.sessions.push(session);
  });
  return NextResponse.json(data);
}
