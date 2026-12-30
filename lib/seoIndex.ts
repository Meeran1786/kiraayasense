/**
 * Which pages search engines may index. The rule (Dec 2026): a page is
 * indexed only once it has at least one approved review, so hundreds of
 * thousands of look-alike empty listings can't make Google judge the whole
 * site as thin. It switches to "index" by itself with the first review.
 *
 * The exception is this allowlist: category and city pages for the launch
 * wedge, Housing & stays in the launch cities, are indexable as long as they
 * list something, so they can start ranking before reviews arrive. Locality
 * pages are never exempt: empty ones differ only by a place name, which
 * Google treats as doorway pages. Edit these two lists to change the launch
 * wedge; lib/sitemap.ts and app/[top]/[[...rest]]/page.tsx both read them.
 */
export const INDEX_ALLOWLIST = {
  /** Top-level category slugs; their types are included. */
  categories: ["housing"],
  /** City slugs (lib/hubs.ts), which are the keys in lib/cities.ts for major cities. */
  cities: ["hyderabad", "bengaluru", "delhi", "mumbai"],
};

/** An allowlisted page needs this many listings to be worth a visit. */
export const MIN_LAUNCH_LISTINGS = 3;

export function isHubIndexable(h: { top: string; city?: string | null; locality?: string | null; listings: number; reviewed: number }): boolean {
  if (h.reviewed > 0) return true;
  if (h.locality || h.listings < MIN_LAUNCH_LISTINGS) return false;
  return INDEX_ALLOWLIST.categories.includes(h.top) && (!h.city || INDEX_ALLOWLIST.cities.includes(h.city));
}
