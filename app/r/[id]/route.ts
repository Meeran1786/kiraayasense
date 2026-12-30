import { cookies } from "next/headers";
import { countOwnerStat, isBot } from "@/lib/ownerStats";

export const dynamic = "force-dynamic";

/**
 * GET /r/:id: a business's review link (?s=qr on the poster). Counts the visit
 * for the owner's dashboard, then opens the review form. Link previews and
 * crawlers are sent on but not counted, and neither is the same browser
 * opening it again within half an hour.
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.id)) return new Response("Not found", { status: 404 });
  const qr = new URL(req.url).searchParams.get("s") === "qr";
  // Relative, because behind nginx req.url carries the internal address.
  const headers = new Headers({ Location: `/property/${params.id}?startReview=1`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  const seen = `ks_r_${params.id.slice(0, 8)}_${qr ? "q" : "l"}`;
  if (req.method === "GET" && !isBot(req) && !cookies().get(seen)) {
    await countOwnerStat(params.id, qr ? "QR_SCAN" : "LINK_CLICK");
    headers.append("Set-Cookie", `${seen}=1; Max-Age=1800; Path=/r; HttpOnly; SameSite=Lax`);
  }
  return new Response(null, { status: 302, headers });
}
