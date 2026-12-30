import { pageUrls, urlsetResponse } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export const GET = async () => urlsetResponse(await pageUrls());
