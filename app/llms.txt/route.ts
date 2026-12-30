import { prisma } from "@/lib/prisma";
import { GUIDES } from "@/lib/guides";
import { getCategoryTree } from "@/lib/db/categories";
import { HOW_RATINGS_WORK } from "@/lib/geo";
import { hubPath } from "@/lib/hubPaths";
import { SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * /llms.txt (https://llmstxt.org): a plain-markdown map of the site for AI
 * assistants and answer engines, so they know what KiraayaSense is, how its
 * ratings work and which URLs answer "best X in Y" questions.
 */
export const revalidate = 86400;

export async function GET() {
  const [tree, cities, listings, reviews] = await Promise.all([
    getCategoryTree(),
    prisma.property.groupBy({
      by: ["state", "district"],
      where: { status: "APPROVED" },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 80,
    }),
    prisma.property.count({ where: { status: "APPROVED" } }),
    prisma.review.count({ where: { status: "APPROVED" } }),
  ]);

  const q = (params: Record<string, string>) => `${SITE_URL}/search?${new URLSearchParams(params).toString()}`;
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} is an Indian review platform for local businesses, rentals and employers: PGs, flats, hostels, hotels, restaurants, cafes, shops, salons, gyms, hospitals, clinics, schools, coaching institutes, banks, IT companies and more. ${listings.toLocaleString("en-IN")} businesses are listed and ${reviews.toLocaleString("en-IN")} reviews have been published.`,
    "",
    HOW_RATINGS_WORK,
    "",
    "Each business page starts with a one-paragraph summary of its rating, how many reviews are verified with proof, and what reviewers rate highest and lowest.",
    "",
    "## Find businesses",
    "",
    `- [Search all businesses](${SITE_URL}/search): filter by state, city, locality, category, rating and verified reviews`,
    `- Business pages: ${SITE_URL}/property/<id>`,
    `- Reviewer profiles: ${SITE_URL}/u/<handle>`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
    "",
    "## Categories",
    "",
    ...tree.map(
      (c) => `- [${c.name}](${SITE_URL}${hubPath({ top: c.slug })}): ${c.children.map((s) => `[${s.name}](${SITE_URL}${hubPath({ top: c.slug, type: s.slug })})`).join(", ")}`
    ),
    "",
    "## Cities",
    "",
    "For one category in a city, add the city to the category address, for example https://kiraayasense.com/housing-stays/pg/hyderabad, and a locality after it, for example /housing-stays/pg/hyderabad/gachibowli.",
    "",
    ...cities
      .filter((c) => c.state && c.district)
      .map((c) => `- [${c.district}, ${c.state}](${q({ state: c.state, city: c.district })}): ${c._count._all.toLocaleString("en-IN")} businesses`),
    "",
    "## Guides",
    "",
    ...GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.summary}`),
    "",
    "## About and policies",
    "",
    `- [About KiraayaSense](${SITE_URL}/about)`,
    `- [Privacy policy](${SITE_URL}/privacy)`,
    `- [Terms of use](${SITE_URL}/terms)`,
    "",
  ];

  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
