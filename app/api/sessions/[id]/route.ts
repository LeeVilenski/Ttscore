import { NextResponse } from "next/server";
import { updateData } from "@/lib/store";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = await updateData((d) => {
    d.sessions = d.sessions.filter((s) => s.id !== id);
  });
  return NextResponse.json(data);
}
