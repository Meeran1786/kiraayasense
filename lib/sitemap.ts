import "server-only";
import { VALID_NAME_WHERE } from "@/lib/businessName";
import { isAllowlistedLanding } from "@/lib/seoIndex";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { GUIDES } from "@/lib/guides";
import type { Prisma } from "@prisma/client";

/**
 * Sitemaps for search engines. /sitemap.xml is an index pointing at
 * /sitemaps/static.xml (home, category and category-in-city pages, legal
 * pages, public profiles) and
 * /sitemaps/businesses-<n>.xml, each holding up to BUSINESSES_PER_FILE
 * published listings (Google allows 50,000 URLs per file).
 */
export const BUSINESSES_PER_FILE = 40_000;

export interface SitemapUrl {
  path: string;
  lastModified?: Date;
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function urlset(urls: SitemapUrl[]): string {
  const body = urls
    .map((u) => `<url><loc>${escape(SITE_URL + u.path)}</loc>${u.lastModified ? `<lastmod>${u.lastModified.toISOString()}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function sitemapIndex(files: string[]): string {
  const body = files.map((f) => `<sitemap><loc>${escape(`${SITE_URL}/sitemaps/${f}`)}</loc></sitemap>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

/**
 * Business pages worth sending to search engines: published, and either
 * reviewed or owner-verified. Others are noindex (app/property/[id]/page.tsx).
 */
const INDEXABLE_BUSINESS: Prisma.PropertyWhereInput = {
  status: "APPROVED",
  ...VALID_NAME_WHERE,
  reviews: { some: { status: "APPROVED" } },
};

export async function sitemapFiles(): Promise<string[]> {
  const count = await prisma.property.count({ where: INDEXABLE_BUSINESS });
  const pages = Math.max(1, Math.ceil(count / BUSINESSES_PER_FILE));
  return ["static.xml", ...Array.from({ length: pages }, (_, i) => `businesses-${i}.xml`)];
}

/** A category-in-a-city page needs this many listings to be worth listing. */
export const MIN_CITY_PAGE_LISTINGS = 3;

/**
 * Category pages (/search?category=…) and category-in-city pages
 * (/search?category=…&city=…) that are indexable: something on them has a
 * review, or they are launch pages on the allowlist with listings. Others are
 * noindex (app/search/page.tsx) and left out here.
 */
async function categoryUrls(): Promise<SitemapUrl[]> {
  const live = { status: "APPROVED" as const, ...VALID_NAME_WHERE };
  const [categories, groups, reviewedGroups] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true },
      select: { id: true, slug: true, parentId: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.property.groupBy({ by: ["categoryId", "district"], where: live, _count: { _all: true } }),
    prisma.property.groupBy({
      by: ["categoryId", "district"],
      where: { ...live, reviews: { some: { status: "APPROVED" } } },
      _count: { _all: true },
    }),
  ]);
  const byId = new Map(categories.map((c) => [c.id, c]));
  const topSlug = (c: { slug: string; parentId: string | null }) => (c.parentId ? byId.get(c.parentId)?.slug ?? c.slug : c.slug);
  // slug -> district -> listings, counting a sub-category's listings for its parent too.
  const tally = (rows: typeof groups) => {
    const counts = new Map<string, Map<string, number>>();
    const add = (slug: string, district: string, n: number) => {
      const cities = counts.get(slug) ?? new Map<string, number>();
      cities.set(district, (cities.get(district) ?? 0) + n);
      counts.set(slug, cities);
    };
    for (const g of rows) {
      const c = byId.get(g.categoryId);
      if (!c) continue;
      add(c.slug, g.district, g._count._all);
      const parent = c.parentId ? byId.get(c.parentId) : undefined;
      if (parent) add(parent.slug, g.district, g._count._all);
    }
    return counts;
  };
  const counts = tally(groups);
  const reviewed = tally(reviewedGroups);
  const sum = (m?: Map<string, number>) => Array.from(m?.values() ?? []).reduce((a, b) => a + b, 0);

  // Same rule as app/search/page.tsx: a page is listed once something on it
  // has a review, or when it is on the launch allowlist (lib/seoIndex.ts).
  const urls: SitemapUrl[] = [];
  for (const c of categories) {
    const cities = counts.get(c.slug);
    if (!cities) continue;
    const slug = encodeURIComponent(c.slug);
    const top = topSlug(c);
    if (sum(reviewed.get(c.slug)) > 0 || isAllowlistedLanding(top, undefined, undefined)) urls.push({ path: `/search?category=${slug}` });
    for (const [district, n] of Array.from(cities.entries()).sort()) {
      const hasReview = (reviewed.get(c.slug)?.get(district) ?? 0) > 0;
      const launch = isAllowlistedLanding(top, district, undefined) && n >= MIN_CITY_PAGE_LISTINGS;
      if (hasReview || launch) urls.push({ path: `/search?category=${slug}&city=${encodeURIComponent(district)}` });
    }
  }
  return urls;
}

export async function staticUrls(): Promise<SitemapUrl[]> {
  const [categories, profiles] = await Promise.all([
    categoryUrls(),
    // Only public profiles with at least one approved, named review are worth indexing.
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        profileVisibility: "PUBLIC",
        handle: { not: null },
        reviews: { some: { status: "APPROVED", isAnonymous: false } },
      },
      select: { handle: true, updatedAt: true },
    }),
  ]);
  return [
    { path: "/" },
    { path: "/search" },
    ...categories,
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

export async function businessUrls(page: number): Promise<SitemapUrl[]> {
  const rows = await prisma.property.findMany({
    where: INDEXABLE_BUSINESS,
    select: { id: true, updatedAt: true },
    orderBy: { createdAt: "asc" },
    skip: page * BUSINESSES_PER_FILE,
    take: BUSINESSES_PER_FILE,
  });
  return rows.map((r) => ({ path: `/property/${r.id}`, lastModified: r.updatedAt }));
}
