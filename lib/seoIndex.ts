import { cityForDistrict } from "@/lib/cities";

/**
 * Which pages search engines may index. The rule (Dec 2026): a page is
 * indexed only once it has at least one approved review, so hundreds of
 * thousands of look-alike empty listings can't make Google judge the whole
 * site as thin. It switches to "index" by itself with the first review.
 *
 * The exception is this allowlist: landing pages for the launch wedge,
 * Housing & stays in the launch cities, stay indexable as long as they list
 * something, so they can start ranking before reviews arrive. Edit these two
 * lists to change the launch wedge; lib/sitemap.ts and app/search/page.tsx
 * both read them.
 */
export const INDEX_ALLOWLIST = {
  /** Top-level category slugs; their sub-categories are included. */
  categories: ["housing"],
  /** Keys of major cities in lib/cities.ts (any of their districts count). */
  cities: ["hyderabad", "delhi", "mumbai"],
};

/**
 * True for a category / city landing page on the allowlist. `topCategory` is
 * the top-level slug of the page's category (the category itself for a
 * top-level one). A category page with no city counts when its category is
 * allowlisted; a city page needs an allowlisted category too.
 */
export function isAllowlistedLanding(topCategory: string | undefined, city: string | undefined, state: string | undefined): boolean {
  if (!topCategory || !INDEX_ALLOWLIST.categories.includes(topCategory)) return false;
  if (!city) return !state; // the national category page; a state-only page is not a launch page
  const major = cityForDistrict(city, state ?? "") ?? (state ? null : guessCity(city));
  return !!major && INDEX_ALLOWLIST.cities.includes(major.key);
}

/** Sitemap URLs carry only the district, not the state: try each allowlisted city's states. */
function guessCity(district: string) {
  for (const state of ["Telangana", "Delhi", "Maharashtra"]) {
    const c = cityForDistrict(district, state);
    if (c) return c;
  }
  return null;
}
