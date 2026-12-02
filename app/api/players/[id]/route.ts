import { NextResponse } from "next/server";
import { updateData } from "@/lib/store";

/**
 * Remove a guest. One who never played is deleted outright; one with results is hidden instead,
 * so their old matches keep a name and stay off the tables (a missing player would count as a regular).
 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let problem = "";
  const data = await updateData((d) => {
    const p = d.players.find((x) => x.id === id);
    if (!p) { problem = "No such player"; return; }
    if (!p.guest) { problem = "Only guests can be removed"; return; }
    const played = d.sessions.some((s) => s.players.includes(id) || s.matches.some((m) => [...m.a, ...m.b].includes(id)));
    if (played) p.hidden = true;
    else d.players = d.players.filter((x) => x.id !== id);
  });
  if (problem) return NextResponse.json({ error: problem }, { status: problem === "No such player" ? 404 : 400 });
  return NextResponse.json(data);
}
