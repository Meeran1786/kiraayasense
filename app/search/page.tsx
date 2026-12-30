import type { Metadata } from "next";
import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { SEARCH_LIMIT, SEARCH_SORTS, searchProperties, type SearchSort } from "@/lib/db/properties";
import { locationOptions } from "@/lib/db/locations";
import { hubForSearch } from "@/lib/hubs";
import { getCategoryTree } from "@/lib/db/categories";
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

/** Filters that a category, city or locality page has an address for. */
const HUB_PARAMS = ["category", "state", "city", "locality"];
const OTHER_PARAMS = ["q", "minRating", "sort", "lat", "lng", "km", "verified", "reviewed", "review", "claim"];

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { category, place } = await describe(searchParams);
  // Category and city pages have their own addresses (app/[top]/[[...rest]]),
  // so only the bare search page is indexed. Every filtered search is not.
  const bare = [...HUB_PARAMS, ...OTHER_PARAMS].every((k) => !searchParams[k as keyof Params]);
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
    ...(bare ? { alternates: { canonical: "/search" } } : { robots: { index: false, follow: true } }),
  };
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  // A plain category, city or locality filter has its own page: send people
  // and old links there for good.
  if (OTHER_PARAMS.every((k) => !searchParams[k as keyof Params])) {
    const hub = await hubForSearch(searchParams);
    if (hub) permanentRedirect(hub);
  }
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
