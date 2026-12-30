import { businessUrls, urlsetResponse } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const page = Number(new URL(req.url).searchParams.get("page") ?? 1);
  if (!Number.isInteger(page) || page < 1) return new Response("Not found", { status: 404 });
  const urls = await businessUrls(page);
  if (!urls.length && page > 1) return new Response("Not found", { status: 404 });
  return urlsetResponse(urls);
}
