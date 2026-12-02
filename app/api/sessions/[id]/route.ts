import { NextResponse } from "next/server";
import { checkPin, updateData } from "@/lib/store";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  if (!checkPin(body?.pin)) return NextResponse.json({ error: "Wrong PIN" }, { status: 401 });
  const data = await updateData((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== id);
  });
  return NextResponse.json(data);
}
