import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAppMode } from "@/lib/mode";

/**
 * POST /api/me/start-mode { mode: "customer" | "business" } → { mode }
 * Saves the answer to the one-time question a new account sees after its
 * first sign-in (components/auth/StartModeQuestion.tsx). It only sets the
 * starting Customer/Business mode; it changes no permissions, and the
 * header switch can change the mode at any time.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId || session.user.status !== "ACTIVE") {
    return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in first" } }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { mode?: unknown } | null;
  if (!isAppMode(body?.mode)) {
    return NextResponse.json({ error: { code: "INVALID_MODE", message: "mode must be customer or business" } }, { status: 400 });
  }
  await prisma.user.update({ where: { id: userId }, data: { startMode: body.mode } });
  return NextResponse.json({ mode: body.mode });
}
