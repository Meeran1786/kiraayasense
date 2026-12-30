import "server-only";
import { VALID_NAME_WHERE } from "@/lib/businessName";
import { getCategoryTree } from "@/lib/db/categories";
import { hubCities, hubPathsFor, localitiesFor } from "@/lib/hubs";
import { hubPath } from "@/lib/hubPaths";
import { INDEX_ALLOWLIST, isHubIndexable } from "@/lib/seoIndex";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { GUIDES } from "@/lib/guides";

/**
 * Sitemaps for search engines. /sitemap.xml is an index of:
 * - /sitemap-hubs.xml: category, city and locality pages
 * - /sitemap-businesses.xml: business pages (?page=2 and up when they
 *   outgrow one file; Google allows 50,000 URLs per file)
 * - /sitemap-pages.xml: home, guides, policies and public profiles
 *
 * Only indexable pages are listed, by the same rules the pages use
 * (lib/seoIndex.ts, app/property/[id]/page.tsx). <lastmod> is the date the
 * latest review was published, so it moves with every new review.
 */
export const BUSINESSES_PER_FILE = 40_000;

export interface SitemapUrl {
  path: string;
  lastModified?: Date;
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const entry = (tag: string, u: SitemapUrl) =>
  `<${tag}><loc>${escape(SITE_URL + u.path)}</loc>${u.lastModified ? `<lastmod>${u.lastModified.toISOString()}</lastmod>` : ""}</${tag}>`;

function xml(root: string, body: string): Response {
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</${root}>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } }
  );
}
export const urlsetResponse = (urls: SitemapUrl[]) => xml("urlset", urls.map((u) => entry("url", u)).join("\n"));
export const sitemapIndexResponse = (files: SitemapUrl[]) => xml("sitemapindex", files.map((f) => entry("sitemap", f)).join("\n"));

const latest = (dates: (Date | undefined)[]) => dates.reduce<Date | undefined>((a, b) => (b && (!a || b > a) ? b : a), undefined);

/** Published listings with a published review, and when each last changed for a reader. */
async function reviewedListings() {
  const rows = await prisma.property.findMany({
    where: { status: "APPROVED", ...VALID_NAME_WHERE, reviews: { some: { status: "APPROVED" } } },
    select: {
      id: true,
      name: true,
      localityId: true,
      state: true,
      district: true,
      locality: { select: { name: true } },
      category: { select: { slug: true, parent: { select: { slug: true } } } },
      reviews: { where: { status: "APPROVED" }, select: { createdAt: true, moderatedAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(({ reviews, ...p }) => ({ ...p, lastModified: latest(reviews.map((r) => r.moderatedAt ?? r.createdAt)) }));
}

export async function sitemapFiles(): Promise<SitemapUrl[]> {
  const listings = await reviewedListings();
  const lastModified = latest(listings.map((l) => l.lastModified));
  const pages = Math.max(1, Math.ceil(listings.length / BUSINESSES_PER_FILE));
  return [
    { path: "/sitemap-hubs.xml", lastModified },
    ...Array.from({ length: pages }, (_, i) => ({ path: `/sitemap-businesses.xml${i ? `?page=${i + 1}` : ""}`, lastModified })),
    { path: "/sitemap-pages.xml" },
  ];
}

export async function businessUrls(page: number): Promise<SitemapUrl[]> {
  return (await reviewedListings())
    .slice((page - 1) * BUSINESSES_PER_FILE, page * BUSINESSES_PER_FILE)
    .map((l) => ({ path: `/property/${l.id}`, lastModified: l.lastModified }));
}

export async function hubUrls(): Promise<SitemapUrl[]> {
  const [listings, tree, cities] = await Promise.all([reviewedListings(), getCategoryTree(), hubCities()]);
  const urls = new Map<string, Date | undefined>();

  // Launch pages, reviewed or not.
  for (const top of tree.filter((c) => INDEX_ALLOWLIST.categories.includes(c.slug))) {
    const groups = await prisma.property.groupBy({
      by: ["categoryId", "state", "district"],
      where: { status: "APPROVED", ...VALID_NAME_WHERE, categoryId: { in: [top.id, ...top.children.map((c) => c.id)] } },
      _count: { _all: true },
    });
    for (const type of [null, ...top.children]) {
      const rows = groups.filter((g) => !type || g.categoryId === type.id);
      const count = (xs: typeof rows) => xs.reduce((n, g) => n + g._count._all, 0);
      const add = (city: string | null, n: number) => {
        if (isHubIndexable({ top: top.slug, city, listings: n, reviewed: 0 })) urls.set(hubPath({ top: top.slug, type: type?.slug, city }), undefined);
      };
      add(null, count(rows));
      for (const slug of INDEX_ALLOWLIST.cities) {
        const city = cities.find((c) => c.slug === slug);
        if (city) add(slug, count(rows.filter((g) => city.places.some((p) => p.state === g.state && p.district === g.district))));
      }
    }
  }

  // Every page that shows a reviewed listing.
  const active = new Set(tree.flatMap((t) => [t.slug, ...t.children.map((c) => c.slug)]));
  for (const l of listings) {
    const top = l.category.parent?.slug ?? l.category.slug;
    if (!active.has(top) || !active.has(l.category.slug)) continue;
    const city = cities.find((c) => c.places.some((p) => p.state === l.state && p.district === l.district));
    const localities = city ? await localitiesFor(city, top, { ...l, localityName: l.locality.name }) : [];
    for (const path of hubPathsFor(top, l.category.parent ? l.category.slug : null, city?.slug, localities.map((x) => x.slug))) {
      urls.set(path, latest([urls.get(path), l.lastModified]));
    }
  }
  return Array.from(urls, ([path, lastModified]) => ({ path, lastModified })).sort((a, b) => a.path.localeCompare(b.path));
}

export async function pageUrls(): Promise<SitemapUrl[]> {
  // Only public profiles with at least one approved, named review are worth indexing.
  const profiles = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      profileVisibility: "PUBLIC",
      handle: { not: null },
      reviews: { some: { status: "APPROVED", isAnonymous: false } },
    },
    select: { handle: true, updatedAt: true },
  });
  return [
    { path: "/" },
    { path: "/search" },
    { path: "/for-businesses" },
    { path: "/about" },
    { path: "/guides" },
    ...GUIDES.map((g) => ({ path: `/guides/${g.slug}`, lastModified: new Date(g.updated) })),
    { path: "/tutorials" },
    { path: "/privacy" },
    { path: "/terms" },
    { path: "/how-we-count-reviews" },
    ...profiles.map((p) => ({ path: `/u/${p.handle}`, lastModified: p.updatedAt })),
  ];
}
