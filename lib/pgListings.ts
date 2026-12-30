/**
 * Map data has no "PG" type, so imports file paying-guest homes under Hostel
 * or a hotel category. A listing is really a PG when its own name says so.
 * Used by the importer for new listings, and by /admin/categories/pgs to move
 * the ones already imported.
 */
export const PG_SLUG = "housing-pg";

/** The categories imports put PGs in by mistake. Nothing else is ever moved. */
export const PG_SOURCE_SLUGS = [
  "housing-hostel",
  "housing-hotel-budget",
  "housing-hotel-luxury",
  "housing-serviced-apartment",
  "housing-flat",
];

// "PG", "PGs", "P.G.", "P G" as a word, or "paying guest(s)".
const PG = /(^|[^a-z0-9])(p\.?\s?g\.?s?|paying\s+guests?)(?=$|[^a-z0-9])/i;
// "PG" in a college or hospital hostel's name means postgraduate.
const POSTGRADUATE = /\b(college|university|medical|institute|vidyalaya|post\s?graduate|pg\s+(block|students?|doctors?|girls'?\s+hostel\s+block))\b/i;

export function isPgName(name: string): boolean {
  return PG.test(name) && !POSTGRADUATE.test(name);
}

/** The category an imported place belongs in, given its name. */
export function refilePg(categorySlug: string, name: string): string {
  return PG_SOURCE_SLUGS.includes(categorySlug) && isPgName(name) ? PG_SLUG : categorySlug;
}
