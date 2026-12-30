import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { hubCounts, hubLinks, hubWhere, resolveHub, type Hub, type HubLink } from "@/lib/hubs";
import { hubPath } from "@/lib/hubPaths";
import { hubDescription, hubFaq, hubHeading, hubPlace, hubRent, hubSummary, hubTitle } from "@/lib/hubContent";
import { isHubIndexable } from "@/lib/seoIndex";
import { listReviewedFirst } from "@/lib/db/properties";
import { locationOptions } from "@/lib/db/locations";
import { getCategoryTree } from "@/lib/db/categories";
import { SHARE_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import { PropertyCard } from "@/components/property/PropertyCard";
import { FilterSidebar } from "@/components/search/FilterSidebar";
import { Breadcrumbs, type Crumb } from "@/components/seo/Breadcrumbs";
import { KeyFacts, type KeyFact } from "@/components/seo/KeyFacts";
import { QuickAnswers } from "@/components/seo/QuickAnswers";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";
import { brand } from "@/lib/brand";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { FollowCta } from "@/components/follow/FollowCta";
import { isFollowing, resolveTarget, type FollowTarget } from "@/lib/follows";
import { getT } from "@/lib/i18n/server";
import { topRated } from "@/lib/geo";
import { categoryName } from "@/lib/i18n/translate";

/**
 * Category, city and locality pages, such as /housing-stays/pg/hyderabad/gachibowli
 * (addresses: lib/hubPaths.ts). Everything that isn't another route ends up
 * here, so an unknown address is a 404.
 */
interface Props {
  params: { top: string; rest?: string[] };
}

const HUB_LISTINGS = 30;
const AREA_LISTINGS = 60;

const load = ({ params }: Props) => resolveHub(params.top, (params.rest ?? []).join("/"));

export async function generateMetadata(props: Props): Promise<Metadata> {
  const hub = await load(props);
  if (!hub) return { title: "Page not found | KiraayaSense", robots: { index: false } };
  const { listings, reviewed } = await hubCounts(hub);
  const title = hubTitle(hub);
  const description = hubDescription(hub, listings, reviewed);
  return {
    title,
    description,
    alternates: { canonical: hub.path },
    robots: { index: isHubIndexable({ top: hub.top.slug, city: hub.city?.slug, locality: hub.locality?.slug, listings, reviewed }), follow: true },
    openGraph: { title, description, url: hub.path, type: "website", siteName: SITE_NAME, locale: "en_IN", images: [SHARE_IMAGE] },
  };
}

/** The same page as filters on /search, which the sidebar and "see all" start from. */
function searchParamsOf(hub: Hub): Record<string, string> {
  const place = hub.city?.places[0];
  return {
    category: (hub.type ?? hub.top).slug,
    ...(place ? { state: place.state, city: place.district } : {}),
    ...(hub.locality?.row ? { locality: hub.locality.row } : {}),
  };
}

export default async function HubPage(props: Props) {
  const hub = await load(props);
  if (!hub) notFound();
  // Another spelling of a popular area: "malleswaram" for "malleshwaram".
  if (`/${[props.params.top, ...(props.params.rest ?? [])].join("/")}` !== hub.path) permanentRedirect(hub.path);
  const base = searchParamsOf(hub);
  const [counts, results, links, categories, locations] = await Promise.all([
    hubCounts(hub),
    listReviewedFirst(hubWhere(hub), hub.locality?.area ? AREA_LISTINGS : HUB_LISTINGS),
    hubLinks(hub),
    getCategoryTree(),
    locationOptions(base.state, base.city),
  ]);
  results.sort((a, b) => b.overallRating - a.overallRating);
  const facts = { ...counts, results, localities: links.localities };
  const faq = hubFaq(hub, facts);
  const t = getT();

  // The heading follows the visitor's language; the summary and answers stay
  // English so search engines see one stable version.
  const category = hub.type ?? hub.top;
  const heading = t.locale === "en" ? hubHeading(hub) : `${categoryName(t, category.slug, category.name)} ${hub.city ? t("search.inPlace", { place: hubPlace(hub) }) : ""}`.trim();

  // The same place that /search?city=… lets a visitor follow.
  const place = hub.city?.places[0];
  const target: FollowTarget | null = hub.locality?.row
    ? { kind: "LOCALITY", localityId: hub.locality.row }
    : place
      ? { kind: "CITY", district: place.district, state: place.state }
      : null;
  const followable = target && (await resolveTarget(target));
  const following = followable ? await isFollowing((await getServerSession(authOptions))?.user?.id, followable.key) : false;

  const top = hub.top.slug;
  const type = hub.type?.slug;
  const crumbs: Crumb[] = [
    { label: categoryName(t, top, hub.top.name), name: hub.top.name, path: hubPath({ top }) },
    ...(hub.type ? [{ label: categoryName(t, hub.type.slug, hub.type.name), name: hub.type.name, path: hubPath({ top, type }) }] : []),
    ...(hub.city ? [{ label: hub.city.name, path: hubPath({ top, type, city: hub.city.slug }) }] : []),
    ...(hub.locality ? [{ label: hub.locality.name, path: hub.path }] : []),
  ];

  const best = topRated(results, 1)[0];
  const rent = hubRent(results);
  const verified = results.reduce((n, p) => n + p.verifiedProofCount, 0);
  const keyFacts: KeyFact[] = best
    ? [
        { label: t("hub.listed"), value: t("hub.listedValue", { n: counts.listings.toLocaleString("en-IN"), reviewed: counts.reviewed.toLocaleString("en-IN") }) },
        {
          label: t("hub.topRated"),
          value: (
            <>
              <Link href={`/property/${best.id}`} className="underline">{best.name}</Link> {t.n("verdict.scoreValue", best.approvedReviewCount, { score: best.overallRating.toFixed(1) })}
            </>
          ),
        },
        ...(rent ? [{ label: t("verdict.rent"), value: `₹${rent.min.toLocaleString("en-IN")}–₹${rent.max.toLocaleString("en-IN")} ${t("prop.rentNote")}` }] : []),
        ...(verified ? [{ label: t("verdict.verified"), value: t.n("count.review", verified) }] : []),
        { label: t("verdict.checks"), value: t("verdict.checksValue") },
      ]
    : [];

  return (
    <main style={{ background: brand.navy, minHeight: "100vh" }}>
      {results.length > 0 && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: hubHeading(hub),
            url: `${SITE_URL}${hub.path}`,
            numberOfItems: results.length,
            itemListElement: results.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: `${SITE_URL}/property/${p.id}` })),
          }}
        />
      )}
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Breadcrumbs crumbs={crumbs} />
        <h1 className="mt-3 text-xl font-bold text-[var(--ks-text)] sm:text-2xl">{heading}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ks-text-muted)]" lang="en" dir="ltr">
          {hubSummary(hub, facts)}
        </p>
        <KeyFacts title={t("verdict.title")} facts={keyFacts} />
        {target && followable && (
          <div className="mt-5" key={followable.key}>
            <FollowCta target={target} name={followable.label} following={following} />
          </div>
        )}

        <div className="mt-6 flex flex-col gap-6 sm:flex-row">
          <Suspense fallback={null}>
            <FilterSidebar categories={categories} locations={locations} base={base} />
          </Suspense>

          <div className="min-w-0 flex-1">
            <LinkRow title={t("hub.types")} links={links.types.map((l) => ({ ...l, label: categoryName(t, l.slug, l.label) }))} />
            <LinkRow title={t(hub.locality ? "hub.nearby" : "hub.localities")} links={links.localities} />

            {results.length === 0 ? (
              <div className="rounded-xl border p-8 text-center text-sm" style={{ borderColor: "var(--ks-border)", color: "var(--ks-text-faint)" }}>
                {t("search.none")}
                <p className="mt-3">
                  <Link href="/business/new" className="font-semibold text-[var(--ks-text)] underline">
                    {t("search.cantFind")}
                  </Link>
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.map((p) => (
                  <PropertyCard key={p.id} property={p} />
                ))}
              </div>
            )}
            {counts.listings > results.length && (!hub.locality || hub.locality.row) && (
              <p className="mt-5 text-center">
                <Link
                  // Any sort keeps this on /search, which has the filters and more results.
                  href={`/search?${new URLSearchParams({ ...base, sort: "review_count_desc" })}`}
                  className="inline-flex rounded-xl border px-5 py-2.5 text-sm font-semibold text-[var(--ks-text)] hover:border-[var(--ks-coral)]"
                  style={{ borderColor: "var(--ks-border-strong)" }}
                >
                  {t("hub.more")}
                </Link>
              </p>
            )}

            <div className="mt-10">
              <QuickAnswers faq={faq} path={hub.path} markup={counts.reviewed > 0} />
            </div>
            <div className="mt-8">
              <LinkRow title={t("hub.cities")} links={links.cities} />
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}

function LinkRow({ title, links }: { title: string; links: HubLink[] }) {
  if (!links.length) return null;
  return (
    <section className="mb-5">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--ks-text-muted)]">{title}</h2>
      <ul className="flex flex-wrap gap-1.5">
        {links.map((l) => (
          <li key={l.path}>
            <Link
              href={l.path}
              className="inline-flex rounded-full border px-3 py-1 text-xs font-medium text-[var(--ks-text)] hover:border-[var(--ks-coral)]"
              style={{ borderColor: "var(--ks-border-strong)" }}
            >
              {l.label}
              <span className="ms-1 text-[var(--ks-text-faint)]">{l.count.toLocaleString("en-IN")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
