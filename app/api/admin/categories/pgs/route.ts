import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/adminAuth";
import { movePgs, undoPgMove } from "@/lib/db/pgMoves";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("MOVE"), keep: z.array(z.string().uuid()).max(20_000).default([]) }),
  z.object({ action: z.literal("UNDO") }),
]);

/** POST /api/admin/categories/pgs: file PG-named listings under PG, or undo the last move. */
export async function POST(req: NextRequest) {
  const auth = await requireSuperAdmin();
  if ("response" in auth) return auth.response;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION", message: "Unknown action" } }, { status: 422 });
  const userId = auth.session.user.id;
  const count = parsed.data.action === "MOVE" ? await movePgs(userId, parsed.data.keep) : await undoPgMove(userId);
  return NextResponse.json({ count });
}
