import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SEARCH_LIMIT, SEARCH_SORTS, countListings, searchProperties, type SearchSort } from "@/lib/db/properties";
import { locationOptions } from "@/lib/db/locations";
import { HOW_RATINGS_WORK, topRated } from "@/lib/geo";
import { SITE_URL } from "@/lib/site";
import { getCategoryTree } from "@/lib/db/categories";
import { isAllowlistedLanding } from "@/lib/seoIndex";
import { PropertyCard } from "@/components/property/PropertyCard";
import { PenLine, Search, Store } from "lucide-react";
import { FilterSidebar } from "@/components/search/FilterSidebar";
import { Footer } from "@/components/layout/Footer";
import { brand, brandGradient } from "@/lib/brand";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FollowCta } from "@/components/follow/FollowCta";
import { isFollowing, resolveTarget, type FollowTarget } from "@/lib/follows";
import { getT } from "@/lib/i18n/server";
import { categoryName } from "@/lib/i18n/translate";

interface SearchPageProps {
  searchParams: {
    q?: string;
    category?: string;
    minRating?: string;
    sort?: string;
    state?: string;
    city?: string;
    locality?: string;
    lat?: string;
    lng?: string;
    km?: string;
    verified?: string;
    reviewed?: string;
    /** "1" when the visitor came from "Write a Proof-Backed Review": tapping a result opens the review form. */
    review?: string;
    /** "1" when an owner came from "Find my business": tapping a result opens the claim form. */
    claim?: string;
  };
}

type Params = SearchPageProps["searchParams"];

function parseNear(p: Params) {
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  const km = Math.min(Math.max(Number(p.km) || 5, 1), 50);
  if (!p.lat || !p.lng || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng, km };
}

/** "PG in Indiranagar, Bengaluru Urban" style heading from the active filters. */
async function describe(p: Params, localityName?: string) {
  const tree = await getCategoryTree();
  const category = p.category ? tree.flatMap((t) => [t, ...t.children]).find((c) => c.slug === p.category) : undefined;
  const near = parseNear(p);
  const area = [localityName, p.city, p.city ? undefined : p.state].filter(Boolean).join(", ");
  // Includes its preposition: "in Indiranagar, Bengaluru Urban" or "within 5 km of you".
  const place = near ? `within ${near.km} km of you` : area ? `in ${area}` : "";
  return { category, place };
}

/**
 * The canonical URL of a category/place page. Spaces are written as %20,
 * exactly as lib/sitemap.ts writes them: URLSearchParams would write "+", and
 * Google then treats the sitemap URL and the canonical as two different pages
 * ("Alternate page with proper canonical tag" / "Google chose different canonical").
 */
function canonicalSearchPath(category?: string, state?: string, city?: string) {
  const parts = [
    ["category", category],
    ["state", state],
    ["city", city],
  ].filter((kv): kv is [string, string] => !!kv[1]);
  return parts.length ? `/search?${parts.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : "/search";
}

/** The top-level category slug a category or sub-category belongs to. */
async function topCategorySlug(slug: string): Promise<string | undefined> {
  const tree = await getCategoryTree();
  return tree.find((t) => t.slug === slug || t.children.some((c) => c.slug === slug))?.slug;
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { category, place } = await describe(searchParams);
  // Category and city pages are worth indexing; free-text, rating, locality
  // and near-me searches are not. Neither is an unknown category or a page
  // with no listings yet: Google reports those as soft 404s.
  const filtersOnly =
    !searchParams.q && !searchParams.minRating && !searchParams.sort && !searchParams.locality && !searchParams.lat &&
    !searchParams.verified && !searchParams.reviewed && !searchParams.review && !searchParams.claim;
  // A landing page is indexed once a listing on it has a review, or when it
  // is on the launch allowlist (Housing & stays in the launch cities) and
  // lists something. Same rule as lib/sitemap.ts.
  const scope = { category: category?.slug, state: searchParams.state, city: searchParams.city };
  const topCategory = category ? (await topCategorySlug(category.slug)) : undefined;
  const indexable =
    filtersOnly &&
    (!searchParams.category || !!category) &&
    ((await countListings(scope, true)) > 0 ||
      (isAllowlistedLanding(topCategory, searchParams.city, searchParams.state) && (await countListings(scope)) > 0));
  const where = ` ${place || "in India"}`;
  const title = category
    ? `${category.name}${where} — reviews and ratings | KiraayaSense`
    : searchParams.q
      ? `"${searchParams.q}" — search | KiraayaSense`
      : place
        ? `Businesses${where} — reviews | KiraayaSense`
        : "Browse businesses | KiraayaSense";
  const subject = category ? category.name : "local businesses";
  return {
    title,
    description: `Compare ${subject}${where} on honest, proof-backed reviews from real customers, tenants and employees.`,
    alternates: { canonical: canonicalSearchPath(category?.slug, searchParams.state, searchParams.city) },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const near = parseNear(searchParams);
  const sortParam = SEARCH_SORTS.includes(searchParams.sort as SearchSort) ? (searchParams.sort as SearchSort) : undefined;
  const [categories, locations, results] = await Promise.all([
    getCategoryTree(),
    locationOptions(searchParams.state, searchParams.city),
    searchProperties({
      q: searchParams.q,
      category: searchParams.category,
      minRating: searchParams.minRating ? Number(searchParams.minRating) : undefined,
      sort: sortParam ?? (near ? "nearest" : "rating_desc"),
      state: searchParams.state,
      city: searchParams.city,
      locality: searchParams.locality,
      near,
      verifiedOnly: searchParams.verified === "1",
      reviewedOnly: searchParams.reviewed === "1",
    }),
  ]);
  const localityName = locations.localities.find((l) => l.value === searchParams.locality)?.label;
  const { category, place } = await describe(searchParams, localityName);
  // The visible heading follows the visitor's language; metadata and the
  // FAQ below stay English so search engines see one stable version.
  const t = getT();
  const claimMode = searchParams.claim === "1";
  const reviewMode = searchParams.review === "1" && !claimMode;
  const area = [localityName, searchParams.city, searchParams.city ? undefined : searchParams.state].filter(Boolean).join(", ");
  const shownPlace = near ? t("search.nearYou", { km: near.km }) : area ? t("search.inPlace", { place: area }) : "";
  // City and locality pages can be followed; free-text and near-me searches can't.
  const followTarget: FollowTarget | null =
    searchParams.q || near || reviewMode || claimMode
      ? null
      : searchParams.locality && /^[0-9a-f-]{36}$/i.test(searchParams.locality)
        ? { kind: "LOCALITY", localityId: searchParams.locality }
        : searchParams.city
          ? { kind: "CITY", district: searchParams.city, ...(searchParams.state ? { state: searchParams.state } : {}) }
          : null;
  const followable = followTarget && (await resolveTarget(followTarget));
  const following = followable ? await isFollowing((await getServerSession(authOptions))?.user?.id, followable.key) : false;
  const heading = searchParams.q
    ? `${t("search.resultsFor", { q: searchParams.q })}${shownPlace ? ` ${shownPlace}` : ""}`
    : `${category ? categoryName(t, category.slug, category.name) : t("search.all")}${shownPlace ? ` ${shownPlace}` : ""}`;

  // Answer-shaped Q&A for category and place pages (GEO): AI answer engines
  // quote these, and FAQPage markup tells them what each answer is for.
  const subject = `${category ? category.name.toLowerCase() : "business"} ${place}`.trim();
  const best = topRated(results);
  const faq =
    !searchParams.q && (category || place) && results.length > 0
      ? [
          {
            q: `Which ${subject} has the best reviews?`,
            a: best.length
              ? `On KiraayaSense the best rated are ${best
                  .map((p) => `${p.name} (${p.overallRating.toFixed(1)}/5 from ${p.approvedReviewCount} review${p.approvedReviewCount === 1 ? "" : "s"})`)
                  .join(", ")}.`
              : `No ${category ? `${category.name.toLowerCase()} listing` : "business"} ${place} has reviews on KiraayaSense yet. Be the first to write one.`.replace(/\s+/g, " "),
          },
          {
            q: `How many ${category ? `${category.name.toLowerCase()} listings` : "businesses"} ${place} are on KiraayaSense?`.replace(/\s+/g, " "),
            a:
              results.length >= SEARCH_LIMIT
                ? `More than ${SEARCH_LIMIT}. Filter by locality to see them all.`
                : `${results.length}, of which ${results.filter((p) => p.approvedReviewCount > 0).length} have reviews and ${results.filter((p) => p.verifiedProofCount > 0).length} have verified reviews.`,
          },
          { q: "How are KiraayaSense ratings calculated?", a: HOW_RATINGS_WORK },
        ]
      : [];

  return (
    <main style={{ background: brand.navy, minHeight: "100vh" }}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="text-xl font-bold text-[var(--ks-text)]">
          {heading}
        </h1>
        <p className="mt-1 text-sm" style={{ color: "var(--ks-text-muted)" }}>
          {results.length >= SEARCH_LIMIT ? t("search.topShown", { n: SEARCH_LIMIT }) : t.n("search.found", results.length)}
        </p>

        {followTarget && followable && (
          <div className="mt-5" key={followable.key}>
            <FollowCta target={followTarget} name={followable.label} following={following} />
          </div>
        )}

        {(reviewMode || claimMode) && (
          <div
            className="mt-5 rounded-xl border p-4"
            style={{ borderColor: "color-mix(in oklch, var(--ks-coral) 45%, transparent)", background: "color-mix(in oklch, var(--ks-coral) 8%, var(--ks-bg-elevated))" }}
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ks-text)]">
              {claimMode ? <Store size={16} style={{ color: "var(--ks-coral)" }} /> : <PenLine size={16} style={{ color: "var(--ks-coral)" }} />}
              {t(claimMode ? "claim.pick" : "search.pickToReview")}
            </p>
            <p className="mt-1 text-xs text-[var(--ks-text-muted)]">{t(claimMode ? "claim.pickHint" : "search.pickToReviewHint")}</p>
            <form action="/search" className="mt-3 flex max-w-xl items-center gap-2">
              <input type="hidden" name={claimMode ? "claim" : "review"} value="1" />
              <div className="flex flex-1 items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-input)" }}>
                <Search size={15} className="shrink-0 text-[var(--ks-text-muted)]" />
                <input
                  name="q"
                  defaultValue={searchParams.q ?? ""}
                  placeholder={t(claimMode ? "biz.searchPlaceholder" : "home.searchPlaceholder")}
                  className="w-full bg-transparent text-sm text-[var(--ks-text)] placeholder:text-[var(--ks-text-faint)] focus:outline-none"
                />
              </div>
              <button type="submit" className="rounded-lg px-4 py-2 text-sm font-bold text-slate-950" style={{ background: brandGradient }}>
                {t("home.search")}
              </button>
            </form>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-6 sm:flex-row">
          <Suspense fallback={null}>
            <FilterSidebar categories={categories} locations={locations} />
          </Suspense>

          <div className="flex-1">
            {results.length === 0 ? (
              <div
                className="rounded-xl border p-8 text-center text-sm"
                style={{ borderColor: "var(--ks-border)", color: "var(--ks-text-faint)" }}
              >
                {t("search.none")}
                <p className="mt-3">
                  <Link
                    href={`/business/new${searchParams.q ? `?name=${encodeURIComponent(searchParams.q)}` : ""}`}
                    className="font-semibold text-[var(--ks-text)] underline"
                  >
                    {t("search.cantFind")}
                  </Link>
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((p) => (
                  <PropertyCard key={p.id} property={p} intent={claimMode ? "claim" : reviewMode ? "review" : undefined} />
                ))}
              </div>
            )}
            {faq.length > 0 && (
              <section className="mt-10 rounded-xl border p-5" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
                <h2 className="text-sm font-semibold text-[var(--ks-text)]">Quick answers</h2>
                <dl className="mt-3 flex flex-col gap-4">
                  {faq.map((f) => (
                    <div key={f.q}>
                      <dt className="text-sm font-medium text-[var(--ks-text)]">{f.q}</dt>
                      <dd className="mt-1 text-sm text-[var(--ks-text-muted)]">{f.a}</dd>
                    </div>
                  ))}
                </dl>
                {/* Structured data only once a listing here has a review (Phase 4 rule). */}
                {results.some((p) => p.approvedReviewCount > 0) && (
                <script
                  type="application/ld+json"
                  // "<" is escaped so a business name can't close the script tag.
                  dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                      "@context": "https://schema.org",
                      "@type": "FAQPage",
                      url: SITE_URL + canonicalSearchPath(category?.slug, searchParams.state, searchParams.city),
                      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
                    }).replace(/</g, "\\u003c"),
                  }}
                />
                )}
              </section>
            )}
            {results.length > 0 && (
              <p className="mt-6 text-center text-xs text-[var(--ks-text-faint)]">
                {t("search.notHere")}{" "}
                <Link href="/business/new" className="underline">
                  {t("search.addBusiness")}
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
