import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { MapPin, IndianRupee, Globe, ShieldCheck } from "lucide-react";
import { getPropertyById } from "@/lib/db/properties";
import { relationshipsForCategory } from "@/lib/db/categories";
import { POINTS } from "@/lib/rewards";
import { FirstReviewCard } from "@/components/property/FirstReviewCard";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { VerifiedBadge } from "@/components/property/VerifiedBadge";
import { PropertyThumb } from "@/components/property/PropertyThumb";
import { RatingBadge } from "@/components/property/RatingBadge";
import { CategoryBreakdown } from "@/components/property/CategoryBreakdown";
import { ReviewList } from "@/components/property/ReviewList";
import { WriteReviewGate } from "@/components/property/WriteReviewGate";
import { Footer } from "@/components/layout/Footer";
import { SourceCredit } from "@/components/property/SourceCredit";
import { brand } from "@/lib/brand";
import { SHARE_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import { metricRange, propertyFaq, propertySummary, rentText } from "@/lib/geo";
import { categoryPlural, schemaType } from "@/lib/categoryNouns";
import { cityOf, localitiesFor } from "@/lib/hubs";
import { hubPath } from "@/lib/hubPaths";
import { nearbyListings } from "@/lib/db/nearby";
import { Breadcrumbs, type Crumb } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { KeyFacts, type KeyFact } from "@/components/seo/KeyFacts";
import { QuickAnswers } from "@/components/seo/QuickAnswers";
import { PropertyCard } from "@/components/property/PropertyCard";
import { categoryName } from "@/lib/i18n/translate";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { managesProperty } from "@/lib/owner";
import Link from "next/link";
import { ShareButton } from "@/components/property/ShareButton";
import { FollowCta } from "@/components/follow/FollowCta";
import { followKey, isFollowing } from "@/lib/follows";
import { getT } from "@/lib/i18n/server";

// Metadata and the page both need the listing; load it once per request.
const loadProperty = cache(getPropertyById);

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await loadProperty(params.id);
  if (!p) return { title: "Business not found — KiraayaSense", robots: { index: false } };
  const place = [p.locality, p.district].filter(Boolean).join(", ");
  const title = `${p.name}, ${place} — ${p.categoryName} reviews | KiraayaSense`;
  const rating =
    p.approvedReviewCount > 0
      ? `Rated ${p.overallRating.toFixed(1)}/5 from ${p.approvedReviewCount} review${p.approvedReviewCount === 1 ? "" : "s"}. `
      : "";
  const description = `${rating}Honest reviews of ${p.name}, ${p.categoryName} in ${place}, ${p.state}. Read what customers, tenants and employees say, or write your own.`;
  return {
    title,
    description,
    alternates: { canonical: `/property/${p.id}` },
    // Listings nobody has reviewed yet look alike to search engines, and
    // 3 lakh+ of them made Google judge the whole site as thin. They stay open
    // to visitors and switch to "index, follow" by themselves with their first
    // approved review. Same rule as lib/sitemap.ts (see lib/seoIndex.ts).
    robots: p.approvedReviewCount > 0 ? { index: true, follow: true } : { index: false, follow: true },
    // A page's openGraph replaces the layout's whole, so the image is repeated here.
    openGraph: { title, description, url: `/property/${p.id}`, type: "website", siteName: SITE_NAME, locale: "en_IN", images: [SHARE_IMAGE] },
  };
}

/** schema.org data so search results can show the business, its address and stars. */
function structuredData(p: NonNullable<Awaited<ReturnType<typeof getPropertyById>>>) {
  return {
    "@context": "https://schema.org",
    "@type": schemaType(p.categorySlug),
    "@id": `${SITE_URL}/property/${p.id}`,
    name: p.name,
    url: `${SITE_URL}/property/${p.id}`,
    description: propertySummary(p),
    ...(p.photos.length ? { image: p.photos.slice(0, 5).map((u) => (u.startsWith("/") ? `${SITE_URL}${u}` : u)) } : {}),
    ...(p.website ? { sameAs: [p.website] } : {}),
    ...(rentText(p) ? { priceRange: `${rentText(p)} a month` } : {}),
    address: {
      "@type": "PostalAddress",
      ...(p.address ? { streetAddress: p.address } : {}),
      addressLocality: p.locality,
      addressRegion: p.state,
      ...(p.pincode ? { postalCode: p.pincode } : {}),
      addressCountry: "IN",
    },
    ...(p.approvedReviewCount > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: p.overallRating.toFixed(1),
            reviewCount: p.approvedReviewCount,
            bestRating: 5,
            worstRating: 1,
          },
          // Google needs a rating on every review it reads.
          review: p.reviews.filter((r) => r.overall !== null).slice(0, 5).map((r) => ({
            "@type": "Review",
            datePublished: r.postedAt,
            author: { "@type": "Person", name: r.reviewer?.name ?? "KiraayaSense reviewer" },
            reviewRating: { "@type": "Rating", ratingValue: r.overall!.toFixed(1), bestRating: 5, worstRating: 1 },
            reviewBody: r.reasons.map((x) => (x.label ? `${x.label}: ${x.text}` : x.text)).join(" ").slice(0, 1000),
          })),
        }
      : {}),
  };
}

type ReviewFilter = "all" | "verified" | "unverified";

export default async function PropertyDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { reviews?: string };
}) {
  const property = await loadProperty(params.id);
  if (!property) notFound();
  const filter: ReviewFilter = searchParams.reviews === "verified" || searchParams.reviews === "unverified" ? searchParams.reviews : "all";
  const shownReviews =
    filter === "all" ? property.reviews : property.reviews.filter((r) => r.proofVerified === (filter === "verified"));
  const filterHref = (f: ReviewFilter) => `/property/${property.id}${f === "all" ? "" : `?reviews=${f}`}#reviews`;
  const session = await getServerSession(authOptions);
  const votedByViewer = session?.user?.id
    ? (
        await prisma.helpfulVote.findMany({
          where: { userId: session.user.id, reviewId: { in: property.reviews.map((r) => r.id) } },
          select: { reviewId: true },
        })
      ).map((v) => v.reviewId)
    : [];
  const [relationships, city, nearby] = await Promise.all([
    relationshipsForCategory(property.categoryId),
    cityOf(property.district, property.state),
    nearbyListings(property),
  ]);
  const viewerManages = session?.user?.id ? await managesProperty(session.user.id, property.id) : false;
  const following = await isFollowing(session?.user?.id, followKey.business(property.id));
  const t = getT();

  const reviewed = property.approvedReviewCount > 0;
  const score = property.overallRating.toFixed(1);
  const range = metricRange(property);
  const rent = rentText(property);
  const verdict: KeyFact[] = reviewed
    ? [
        {
          label: t("verdict.score"),
          value:
            property.verifiedProofCount === property.approvedReviewCount
              ? t.n("verdict.scoreVerified", property.approvedReviewCount, { score })
              : `${t.n("verdict.scoreValue", property.approvedReviewCount, { score })} (${t("prop.reviewsSplit", { verified: property.verifiedProofCount, unverified: property.unverifiedCount })})`,
        },
        ...(rent ? [{ label: t("verdict.rent"), value: `${rent} ${t(property.rentFromReviewers ? "prop.rentNote" : "prop.perMonth")}` }] : []),
        ...(range
          ? [
              { label: t("verdict.best"), value: `${range.best.label} (${range.best.average.toFixed(1)})` },
              // "Needs work" would be unfair to a lowest score that is still good.
              { label: t(range.worst.average < 3.5 ? "verdict.needsWork" : "verdict.lowest"), value: `${range.worst.label} (${range.worst.average.toFixed(1)})` },
            ]
          : []),
        { label: t("verdict.checks"), value: t("verdict.checksValue") },
      ]
    : [];

  // Home > Housing & stays > Hyderabad > Gachibowli > this business.
  const top = property.parentCategorySlug ?? property.categorySlug;
  const type = property.parentCategorySlug ? property.categorySlug : null;
  // The popular area around it first (Gachibowli), then its own neighbourhood.
  const localities = city ? await localitiesFor(city, top, { localityId: property.localityId, localityName: property.locality, name: property.name }) : [];
  const area = localities[0];
  const crumbs: Crumb[] = [
    { label: categoryName(t, top, property.parentCategoryName ?? property.categoryName), name: property.parentCategoryName ?? property.categoryName, path: hubPath({ top }) },
    ...(city ? [{ label: city.name, path: hubPath({ top, city: city.slug }) }] : []),
    ...(city && area ? [{ label: area.name, path: hubPath({ top, city: city.slug, locality: area.slug }) }] : []),
    { label: property.name, path: `/property/${property.id}` },
  ];
  const kind = t.locale === "en" ? categoryPlural(property.categorySlug) ?? property.categoryName : categoryName(t, property.categorySlug, property.categoryName);
  const hubLinks = city
    ? [
        ...localities.map((l) => ({ label: `${kind} ${t("search.inPlace", { place: l.name })}`, path: hubPath({ top, type, city: city.slug, locality: l.slug }) })),
        { label: `${kind} ${t("search.inPlace", { place: city.name })}`, path: hubPath({ top, type, city: city.slug }) },
      ]
    : [];

  return (
    <main style={{ background: brand.navy, minHeight: "100vh" }}>
      {/* The business, AggregateRating + Review data only once there is a review to describe. */}
      {property.approvedReviewCount > 0 && (
        <JsonLd data={structuredData(property)} />
      )}
      <PropertyThumb tone={property.heroTone} name={property.name} src={property.photos[0]} housing={property.isHousing} className="h-56 w-full sm:h-72" />
      {property.photos.length > 1 && (
        <div className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 pt-3 sm:px-6">
          {property.photos.slice(1).map((url) => (
            <a key={url} href={url} target="_blank" rel="noopener" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by nginx */}
              <img src={url} alt={`Photo of ${property.name}`} loading="lazy" className="h-20 w-28 rounded-lg object-cover" />
            </a>
          ))}
        </div>
      )}

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-4">
          <Breadcrumbs crumbs={crumbs} />
        </div>
        <div className="flex flex-col gap-6 lg:flex-row">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold text-[var(--ks-text)]">{property.name}</h1>
                <p className="mt-1 text-sm" style={{ color: "var(--ks-text-muted)" }}>
                  {property.parentCategoryName ? `${property.parentCategoryName} · ` : ""}
                  {property.categoryName}
                </p>
                <p className="mt-1 flex items-center gap-1 text-sm" style={{ color: "var(--ks-text-faint)" }}>
                  <MapPin size={14} className="shrink-0" />
                  {property.address ? `${property.address}, ` : ""}
                  {property.locality}, {property.district}, {property.state}
                  {property.pincode ? ` — ${property.pincode}` : ""}
                </p>
                {property.website && (
                  <p className="mt-1 flex items-center gap-1 text-sm" style={{ color: "var(--ks-text-faint)" }}>
                    <Globe size={13} className="shrink-0" />
                    <a href={property.website} target="_blank" rel="noopener noreferrer nofollow" className="truncate hover:underline">
                      {property.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
                    </a>
                  </p>
                )}
                {property.isHousing && property.approxRentMin !== null && property.approxRentMax !== null && (
                  <p className="mt-1 flex items-center gap-1 text-sm" style={{ color: "var(--ks-text-faint)" }}>
                    <IndianRupee size={13} />
                    {property.approxRentMin.toLocaleString("en-IN")}–{property.approxRentMax.toLocaleString("en-IN")}
                    <span className="text-xs text-[var(--ks-text-faint)]">{t(property.rentFromReviewers ? "prop.rentNote" : "prop.perMonth")}</span>
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {property.verifiedProofCount > 0 && <VerifiedBadge count={property.verifiedProofCount} size="md" />}
                <CompareToggle size="md" item={{ id: property.id, name: property.name, group: property.parentCategoryName ?? property.categoryName }} />
                <ShareButton name={property.name} url={`${SITE_URL}/property/${property.id}`} />
                <RatingBadge rating={property.overallRating} size="lg" />
              </div>
            </div>

            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--ks-text-muted)]" lang="en" dir="ltr">{propertySummary(property)}</p>
            <KeyFacts title={t("verdict.title")} facts={verdict} />

            {!viewerManages && (
              <div className="mt-5">
                <FollowCta target={{ kind: "BUSINESS", propertyId: property.id }} name={property.name} following={following} />
              </div>
            )}

            <hr className="my-6 border-0 border-t" style={{ borderColor: "var(--ks-border)" }} />

            <section>
              <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <p className="text-sm text-[var(--ks-text)]">
                  <span className="font-semibold">
                    {property.approvedReviewCount > 0 ? `${property.overallRating.toFixed(1)} ★ · ` : ""}
                    {t.n("count.review", property.approvedReviewCount)}
                  </span>
                  {property.approvedReviewCount > 0 && (
                    <span className="text-[var(--ks-text-muted)]">
                      {" "}
                      ({t("prop.reviewsSplit", { verified: property.verifiedProofCount, unverified: property.unverifiedCount })})
                    </span>
                  )}
                </p>
                <Link href="/how-we-count-reviews" className="text-xs font-medium text-[var(--ks-coral)] hover:underline">
                  {t("prop.howWeCount")}
                </Link>
              </div>
              {property.metrics.length > 0 && (
                <h2 className="mb-3 text-sm font-semibold text-[var(--ks-text)]">{t("prop.detailRatings")}</h2>
              )}
              <CategoryBreakdown metrics={property.metrics} />
            </section>

            <hr className="my-6 border-0 border-t" style={{ borderColor: "var(--ks-border)" }} />

            <section id="reviews" className="scroll-mt-20">
              <h2 className="mb-3 text-sm font-semibold text-[var(--ks-text)]">{t("prop.reviews")}</h2>
              {property.verifiedProofCount > 0 && property.unverifiedCount > 0 && (
                <nav className="mb-4 flex flex-wrap gap-2" aria-label={t("prop.reviews")}>
                  {(
                    [
                      ["all", t("prop.filterAll", { n: property.approvedReviewCount })],
                      ["verified", t("prop.filterVerified", { n: property.verifiedProofCount })],
                      ["unverified", t("prop.filterUnverified", { n: property.unverifiedCount })],
                    ] as [ReviewFilter, string][]
                  ).map(([f, label]) => (
                    <Link
                      key={f}
                      href={filterHref(f)}
                      scroll={false}
                      aria-current={filter === f ? "page" : undefined}
                      className="flex min-h-[36px] items-center rounded-full border px-3.5 text-xs font-semibold"
                      style={
                        filter === f
                          ? { background: brand.white, color: "var(--ks-bg)", borderColor: brand.white }
                          : { borderColor: "var(--ks-border-strong)", color: "var(--ks-text-muted)" }
                      }
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
              )}
              {property.approvedReviewCount === 0 ? (
                <FirstReviewCard name={property.name} pioneerPoints={POINTS.PIONEER} isHousing={property.isHousing} />
              ) : (
                <ReviewList reviews={shownReviews} votedByViewer={votedByViewer} />
              )}
            </section>

            <div className="mt-8">
              <QuickAnswers faq={propertyFaq(property)} path={`/property/${property.id}`} markup={reviewed} />
            </div>

            {(nearby.length > 0 || hubLinks.length > 0) && (
              <section className="mt-8">
                <h2 className="mb-3 text-sm font-semibold text-[var(--ks-text)]">{t("nearby.title", { category: kind, place: property.locality })}</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {nearby.map((p) => (
                    <PropertyCard key={p.id} property={p} />
                  ))}
                </div>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {hubLinks.map((l) => (
                    <li key={l.path}>
                      <Link
                        href={l.path}
                        className="inline-flex rounded-full border px-3.5 py-2 text-xs font-semibold text-[var(--ks-text)] hover:border-[var(--ks-coral)]"
                        style={{ borderColor: "var(--ks-border-strong)" }}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="w-full shrink-0 lg:w-80">
            <div className="lg:sticky lg:top-20">
              {viewerManages && (
                <Link
                  href={`/owner/${property.id}`}
                  className="mb-3 block rounded-xl border p-4 text-sm transition-opacity hover:opacity-90"
                  style={{ borderColor: "var(--ks-coral)", background: "var(--ks-bg-elevated)" }}
                >
                  <span className="font-semibold text-[var(--ks-text)]">{t("prop.youManage")}</span>
                  <span className="mt-0.5 block text-xs text-[var(--ks-text-muted)]">{t("prop.youManageHint")}</span>
                </Link>
              )}
              <WriteReviewGate
                propertyId={property.id}
                propertyName={property.name}
                categoryId={property.categoryId}
                relationships={relationships}
                isHousing={property.isHousing}
                welcomePoints={POINTS.SIGNUP}
              />

              <div className="mt-3">
                <SourceCredit propertyId={property.id} ownerVerified={property.ownerVerified} />
              </div>

              <p className="mt-3 text-[11px] leading-relaxed" style={{ color: "var(--ks-text-faint)" }}>
                {t("prop.approvalNote")}
              </p>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] font-medium leading-relaxed" style={{ color: "var(--ks-text-muted)" }}>
                <ShieldCheck size={13} className="mt-0.5 shrink-0" style={{ color: "var(--ks-verified)" }} />
                {t("prop.noPayToHide")}
              </p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
