import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { referralProgress } from "@/lib/referralProgress";

export const dynamic = "force-dynamic";

/** GET /api/me/referral: the signed-in user's invite link and progress, for the screen after a review. */
export async function GET() {
  const session = await getServerSession(authOptions);
  const data = session?.user?.id ? await referralProgress(session.user.id) : null;
  if (!data) return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in first" } }, { status: 401 });
  return NextResponse.json(data);
}
