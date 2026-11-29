import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { runSocialPost } from "@/lib/social/run";

/**
 * POST /api/cron/social-post — the daily post to KiraayaSense's own social
 * accounts, called at 6 PM IST by deploy/social-post.sh with
 * "Authorization: Bearer $CRON_SECRET". Add ?dry=1 to see what would be
 * posted without posting.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const ok = secret.length >= 16 && given.length === secret.length && timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return NextResponse.json({ error: { code: "FORBIDDEN" } }, { status: 403 });
  const result = await runSocialPost({ dryRun: req.nextUrl.searchParams.get("dry") === "1" });
  return NextResponse.json({ ok: true, ...result });
}
