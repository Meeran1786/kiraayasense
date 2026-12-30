import { sitemapFiles, sitemapIndexResponse } from "@/lib/sitemap";

export const dynamic = "force-dynamic";

export const GET = async () => sitemapIndexResponse(await sitemapFiles());
