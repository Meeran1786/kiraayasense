/**
 * Addresses of the city and locality pages ("hubs"), safe for client code:
 *
 *   /housing-stays                              a top-level category
 *   /housing-stays/pg                           one of its types
 *   /housing-stays/hyderabad/gachibowli         category in a city, locality
 *   /housing-stays/pg/hyderabad/gachibowli      type in a city, locality
 *
 * app/[top]/[[...rest]]/page.tsx serves them. lib/hubs.ts resolves them.
 */

/** Category slugs whose address differs from the slug in the database. */
const TOP_ALIASES: Record<string, string> = { housing: "housing-stays" };
const TOP_BY_ALIAS = new Map(Object.entries(TOP_ALIASES).map(([slug, alias]) => [alias, slug]));

export const topSegment = (topSlug: string) => TOP_ALIASES[topSlug] ?? topSlug;
/** The category slug behind an address segment; null for a slug that has an alias (one address per page). */
export const topFromSegment = (segment: string) => TOP_BY_ALIAS.get(segment) ?? (TOP_ALIASES[segment] ? null : segment);

/** "housing-pg" under "housing" is just "pg". */
export const typeSegment = (topSlug: string, typeSlug: string) =>
  typeSlug.startsWith(`${topSlug}-`) ? typeSlug.slice(topSlug.length + 1) : typeSlug;

/** "HSR Layout" -> "hsr-layout". Empty for names with no Latin letters or digits: those get no page. */
export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export function hubPath(h: { top: string; type?: string | null; city?: string | null; locality?: string | null }): string {
  return `/${[topSegment(h.top), h.type ? typeSegment(h.top, h.type) : null, h.city, h.city ? h.locality : null].filter(Boolean).join("/")}`;
}
