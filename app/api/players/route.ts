import { NextResponse } from "next/server";
import { checkPin, updateData } from "@/lib/store";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!checkPin(body?.pin)) return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });
  const name = String(body?.name ?? "").trim().slice(0, 24);
  if (!name) return NextResponse.json({ error: "Name needed" }, { status: 400 });

  let id = "";
  const data = await updateData((d) => {
    const existing = d.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (existing) { id = existing.id; return; }
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "guest";
    id = base;
    for (let n = 2; d.players.some((p) => p.id === id); n++) id = `${base}-${n}`;
    d.players.push({ id, name, guest: body?.guest !== false });
  });
  return NextResponse.json({ ...data, newId: id });
}
