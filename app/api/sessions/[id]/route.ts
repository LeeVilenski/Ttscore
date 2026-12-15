import { NextResponse } from "next/server";
import { updateData } from "@/lib/store";

/** Change a saved result. Only its date can be changed. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const date = body?.date;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    return NextResponse.json({ error: "That date doesn't look right" }, { status: 400 });
  try {
    const data = await updateData((d) => {
      const s = d.sessions.find((x) => x.id === id);
      if (!s) throw new Error("That result has already been deleted");
      s.date = date;
    });
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = await updateData((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== id);
  });
  return NextResponse.json(data);
}
