import "server-only";
import { prisma } from "@/lib/prisma";
import { categoryIdsForSlug } from "@/lib/db/categories";
import { nearbyPropertyIds, placeCounts } from "@/lib/db/locations";
import { staleCache } from "@/lib/staleCache";
import type { RelationshipKey } from "@/lib/relationships";
import type { Prisma } from "@prisma/client";
import { reviewWeight, weightedAverage } from "@/lib/reviewWeights";
import { RENT_QUESTION_KEY } from "@/lib/reviewValidation";
import { isValidBusinessName, VALID_NAME_WHERE } from "@/lib/businessName";
import { cityForDistrict, type MajorCity } from "@/lib/cities";
import { searchLocalityWhere } from "@/lib/hubs";

export type DataSourceKey = "USER" | "ADMIN" | "OSM" | "OVERTURE" | "MCA";

/**
 * Read side for business ("property") pages, cards and search. Ratings are
 * computed per question key across every approved review, whatever question
 * set version each review answered.
 */

export interface DbReviewReason {
  id: string;
  /** NOTE is the short review's comment (id "comment"), shown first without a label. */
  type: "PRO" | "CON" | "NOTE";
  questionKey: string | null;
  label: string;
  text: string;
}

export interface DbReview {
  id: string;
  reviewerInitial: string;
  /** Set when the reviewer posted under their name and keeps a public profile. */
  reviewer: { name: string; handle: string } | null;
  /** How the reviewer knows the business; optional since the short review. */
  relationship: RelationshipKey | null;
  postedAgo: string;
  reasons: DbReviewReason[];
  facts: { label: string; value: string }[];
  mediaCount: number;
  /** Approved photos attached to this review. */
  photoUrls: string[];
  proofVerified: boolean;
  /** The optional detail ratings, e.g. { label: "Safety", value: 5 }. */
  ratings: { label: string; value: number }[];
  /** This review earned reward points; shown as a disclosure label. */
  rewarded: boolean;
  helpfulCount: number;
  overall: number | null;
  postedOn: string;
  postedAt: string; // ISO date, for structured data
  createdAt: string; // full ISO timestamp, for "3 days ago" in the reader's language
  ownerResponse?: string;
  /** The same reviewer's earlier visits to this business, newest first. */
  earlierVisits: DbReview[];
}

export interface DbMetric {
  key: string;
  label: string;
  average: number;
  count: number;
}

export interface DbProperty {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  parentCategorySlug: string | null;
  parentCategoryName: string | null;
  isHousing: boolean;
  locality: string;
  localityId: string;
  district: string;
  state: string;
  pincode: string;
  address: string | null;
  website: string | null;
  source: DataSourceKey;
  ownerVerified: boolean;
  approxRentMin: number | null;
  approxRentMax: number | null;
  /** The range comes from reviewers' answers, not from an admin. */
  rentFromReviewers: boolean;
  /** Weighted average of each reviewer's latest overall rating; see lib/reviewWeights.ts. */
  overallRating: number;
  approvedReviewCount: number;
  verifiedProofCount: number;
  /** approvedReviewCount - verifiedProofCount. */
  unverifiedCount: number;
  metrics: DbMetric[];
  /** Answers to "Was your deposit returned in full?", one per reviewer. */
  depositReturned: { yes: number; total: number };
  heroTone: string;
  /** Approved review photos, newest first (at most 12). The first is the cover. */
  photos: string[];
  reviews: DbReview[];
}

const propertyInclude = {
  locality: true,
  category: { include: { parent: true } },
  reviews: {
    where: { status: "APPROVED" as const },
    include: {
      answers: { include: { question: true } },
      reasons: true,
      media: true,
      proofs: true,
      ownerResponse: true,
      user: { include: { _count: { select: { reviews: { where: { status: "APPROVED" as const } } } } } },
      questionSet: { include: { questions: true } },
      pointEvents: { where: { kind: "VERIFIED_REVIEW" as const }, select: { id: true } },
      _count: { select: { helpfulVotes: true } },
    },
    orderBy: { createdAt: "desc" as const },
  },
} satisfies Prisma.PropertyInclude;

type PropertyWithRelations = Prisma.PropertyGetPayload<{ include: typeof propertyInclude }>;

function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  const units: [number, string][] = [
    [31536000, "year"],
    [2592000, "month"],
    [604800, "week"],
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
  ];
  for (const [secs, label] of units) {
    const count = Math.floor(seconds / secs);
    if (count >= 1) return `${count} ${label}${count > 1 ? "s" : ""} ago`;
  }
  return "just now";
}

// Deterministic tint for the placeholder tile (no real photo pipeline yet —
// see components/property/PropertyThumb.tsx).
function heroToneFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const hue = hash % 360;
  return `oklch(60% 0.15 ${hue})`;
}

/** Public URL for an uploaded review photo (served by nginx from public/uploads). */
function mediaUrl(storageKey: string): string | null {
  if (/^https:\/\//.test(storageKey)) return storageKey;
  if (/^reviews\/[\w.-]+$/.test(storageKey)) return `/uploads/${storageKey}`;
  return null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function formatFact(answer: PropertyWithRelations["reviews"][number]["answers"][number]): string | null {
  if (answer.boolValue !== null) return answer.boolValue ? "Yes" : "No";
  if (answer.choiceValue !== null) return answer.choiceValue;
  if (answer.numberValue !== null) return answer.numberValue.toLocaleString("en-IN");
  return null;
}

const DEPOSIT_QUESTION_KEY = "DEPOSIT_RETURNED";

/** Reviewers who must share their rent before a range is shown, so nobody's own rent can be read from it. */
export const MIN_RENT_ANSWERS = 3;

/**
 * Rent range from reviewers' answers, rounded outwards to ₹500 so its ends
 * aren't anyone's exact rent; the admin-entered range until there are enough.
 */
function rentRange(rents: number[], p: { approxRentMin: number | null; approxRentMax: number | null }) {
  if (rents.length >= MIN_RENT_ANSWERS) {
    return {
      approxRentMin: Math.floor(Math.min(...rents) / 500) * 500,
      approxRentMax: Math.ceil(Math.max(...rents) / 500) * 500,
      rentFromReviewers: true,
    };
  }
  return { approxRentMin: p.approxRentMin || null, approxRentMax: p.approxRentMax || null, rentFromReviewers: false };
}

function hydrateProperty(p: PropertyWithRelations): DbProperty {
  const totals = new Map<string, { label: string; order: number; sum: number; count: number }>();
  const rents: number[] = [];
  const depositReturned = { yes: 0, total: 0 };
  const scored: { stars: number; weight: number }[] = [];

  // Reviews come newest first. A reviewer's first one here is their latest
  // visit: only that one counts toward the rating; older visits are shown
  // under it as history.
  const latestSeen = new Set<string>();
  const all = p.reviews.map((review) => {
    const isLatest = !latestSeen.has(review.userId);
    latestSeen.add(review.userId);
    const stars: number[] = [];
    const ratings: DbReview["ratings"] = [];
    const labels = new Map((review.questionSet?.questions ?? []).map((q) => [q.key, q.label]));
    const facts: DbReview["facts"] = [];

    for (const answer of review.answers) {
      if (answer.starValue !== null) {
        stars.push(answer.starValue);
        ratings.push({ label: answer.question.label, value: answer.starValue });
        if (!isLatest) continue;
        const entry = totals.get(answer.questionKey) ?? {
          label: answer.question.label,
          order: answer.question.sortOrder,
          sum: 0,
          count: 0,
        };
        entry.sum += answer.starValue;
        entry.count += 1;
        totals.set(answer.questionKey, entry);
        continue;
      }
      if (isLatest && answer.questionKey === RENT_QUESTION_KEY && answer.numberValue) rents.push(answer.numberValue);
      if (isLatest && answer.questionKey === DEPOSIT_QUESTION_KEY && answer.boolValue !== null) {
        depositReturned.total += 1;
        if (answer.boolValue) depositReturned.yes += 1;
      }
      const value = formatFact(answer);
      // Rent is shown only as the business's range, never per review.
      if (value !== null && answer.questionKey !== RENT_QUESTION_KEY) facts.push({ label: answer.question.label, value });
    }

    const verified = review.proofs.some((proof) => proof.status === "APPROVED");
    // Short reviews carry their own overall stars; older ones use the mean
    // of their star answers.
    const overall = review.overallStars ?? (stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : null);
    if (isLatest && overall !== null) {
      scored.push({
        stars: overall,
        weight: reviewWeight({
          verified,
          approvedReviewsByUser: review.user._count.reviews,
          accountCreatedAt: review.user.createdAt,
          reviewCreatedAt: review.createdAt,
        }),
      });
    }
    const reasons: DbReviewReason[] = review.reasons.map((r) => ({
      id: r.id,
      type: r.type as "PRO" | "CON",
      questionKey: r.questionKey,
      label: r.questionKey ? labels.get(r.questionKey) ?? r.questionKey : r.type === "PRO" ? "Does well" : "To fix",
      text: r.text,
    }));
    if (review.comment) reasons.unshift({ id: "comment", type: "NOTE", questionKey: null, label: "", text: review.comment });

    return {
      id: review.id,
      reviewerInitial: review.isAnonymous ? "?" : (review.user.displayName?.trim().charAt(0) || "?").toUpperCase(),
      reviewer:
        !review.isAnonymous && review.user.profileVisibility === "PUBLIC" && review.user.handle
          ? { name: review.user.displayName, handle: review.user.handle }
          : null,
      relationship: (review.relationship as RelationshipKey | null) ?? null,
      postedAgo: timeAgo(review.createdAt),
      reasons,
      facts,
      mediaCount: review.media.length,
      photoUrls: review.media.filter((m) => m.kind === "PHOTO" && m.status === "APPROVED").map((m) => mediaUrl(m.storageKey)).filter((u): u is string => !!u),
      proofVerified: verified,
      ratings,
      rewarded: review.pointEvents.length > 0,
      helpfulCount: review._count.helpfulVotes,
      overall: overall === null ? null : round1(overall),
      postedOn: review.createdAt.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      postedAt: review.createdAt.toISOString().slice(0, 10),
      createdAt: review.createdAt.toISOString(),
      ownerResponse: review.ownerResponse?.status === "APPROVED" ? review.ownerResponse.text : undefined,
      earlierVisits: [],
      groupKey: `${review.userId}:${review.isAnonymous}`,
    };
  });

  // Group visits under the reviewer's newest review. Named and anonymous
  // reviews are never grouped together, so anonymity holds.
  const reviews: DbReview[] = [];
  const heads = new Map<string, DbReview>();
  for (const { groupKey, ...review } of all) {
    const head = heads.get(groupKey);
    if (head) head.earlierVisits.push(review);
    else {
      heads.set(groupKey, review);
      reviews.push(review);
    }
  }
  const raters = latestSeen.size;
  // Counted on each reviewer's latest visit, like the score.
  const latestByUser = new Map<string, (typeof p.reviews)[number]>();
  for (const r of p.reviews) if (!latestByUser.has(r.userId)) latestByUser.set(r.userId, r);
  const verifiedRaters = Array.from(latestByUser.values()).filter((r) => r.proofs.some((x) => x.status === "APPROVED")).length;

  const metrics: DbMetric[] = Array.from(totals.entries())
    .map(([key, t]) => ({ key, label: t.label, order: t.order, average: round1(t.sum / t.count), count: t.count }))
    .sort((a, b) => b.count - a.count || a.order - b.order);

  const overallRating = round1(weightedAverage(scored));

  return {
    id: p.id,
    name: p.name,
    categoryId: p.categoryId,
    categoryName: p.category.name,
    categorySlug: p.category.slug,
    parentCategorySlug: p.category.parent?.slug ?? null,
    parentCategoryName: p.category.parent?.name ?? null,
    isHousing: (p.category.parent ?? p.category).slug === "housing",
    locality: p.locality.name,
    localityId: p.localityId,
    district: p.district,
    state: p.state,
    pincode: p.pincode,
    address: [p.doorNumber, p.street].filter(Boolean).join(", ") || null,
    website: p.website,
    source: p.source as DataSourceKey,
    ownerVerified: p.claimStatus === "VERIFIED",
    ...rentRange(rents, p),
    overallRating,
    approvedReviewCount: raters,
    verifiedProofCount: verifiedRaters,
    unverifiedCount: raters - verifiedRaters,
    metrics,
    depositReturned,
    heroTone: heroToneFor(p.name),
    photos: all.flatMap((r) => r.photoUrls).slice(0, 12),
    reviews,
  };
}

/** "Top-rated by reviewers" on the home page only shows listings at or above this. */
export const TOP_RATED_MIN_RATING = 4.0;
/** ...that also have at least this many reviewers with approved proof. */
export const TOP_RATED_MIN_VERIFIED = 1;

/**
 * Home page "Top-rated by reviewers": only listings with a real name, at
 * least one verified (proof-approved) reviewer and a score of 4.0 or more,
 * ranked by verified reviewers, then score, then total reviewers.
 */
export async function getFeaturedProperties(limit = 6): Promise<DbProperty[]> {
  const properties = await prisma.property.findMany({
    where: {
      status: "APPROVED",
      ...VALID_NAME_WHERE,
      reviews: { some: { status: "APPROVED", proofs: { some: { status: "APPROVED" } } } },
    },
    include: propertyInclude,
  });
  return properties
    .filter((p) => isValidBusinessName(p.name))
    .map(hydrateProperty)
    .filter((p) => p.verifiedProofCount >= TOP_RATED_MIN_VERIFIED && p.overallRating >= TOP_RATED_MIN_RATING)
    .sort(
      (a, b) =>
        b.verifiedProofCount - a.verifiedProofCount ||
        b.overallRating - a.overallRating ||
        b.approvedReviewCount - a.approvedReviewCount
    )
    .slice(0, limit);
}

export async function getPropertyById(id: string): Promise<DbProperty | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const property = await prisma.property.findFirst({
    where: { id, status: "APPROVED" },
    include: propertyInclude,
  });
  // A placeholder name ("#NA", "null") is an import artefact, not a business page.
  return property && isValidBusinessName(property.name) ? hydrateProperty(property) : null;
}

export const SEARCH_LIMIT = 60;

/**
 * Listings matching `where`, the most reviewed first. Nearly every listing
 * has no reviews, so those are loaded without the review tables: that keeps
 * pages covering tens of thousands of listings quick.
 */
export async function listReviewedFirst(where: Prisma.PropertyWhereInput, limit: number, reviewedOnly = false): Promise<DbProperty[]> {
  const reviewed = await prisma.property.findMany({
    where: { AND: [where, { reviews: { some: { status: "APPROVED" } } }] },
    include: propertyInclude,
    orderBy: [{ reviews: { _count: "desc" } }, { name: "asc" }],
    take: limit,
  });
  const rest =
    reviewedOnly || reviewed.length >= limit
      ? []
      : await prisma.property.findMany({
          where: { AND: [where, { reviews: { none: { status: "APPROVED" } } }] },
          include: { locality: true, category: { include: { parent: true } } },
          orderBy: { name: "asc" },
          take: limit - reviewed.length,
        });
  return [...reviewed, ...rest.map((p) => ({ ...p, reviews: [] }))].filter((p) => isValidBusinessName(p.name)).map(hydrateProperty);
}

export interface SearchFilters {
  q?: string;
  category?: string; // category or sub-category slug
  minRating?: number;
  sort?: SearchSort;
  state?: string;
  city?: string; // the listing's district
  locality?: string; // locality id
  near?: { lat: number; lng: number; km: number };
  /** Only listings with at least one review approved with proof. */
  verifiedOnly?: boolean;
  /** Only listings with at least one approved review. */
  reviewedOnly?: boolean;
}

export type SearchSort = "rating_desc" | "review_count_desc" | "newest" | "nearest";
export const SEARCH_SORTS: SearchSort[] = ["rating_desc", "review_count_desc", "newest", "nearest"];

/**
 * Listings whose name, city, state, pincode, locality or category contains
 * `q`. The words are looked up in the small tables first, so the listings
 * themselves are matched on plain indexed columns instead of joining every
 * one of them to its locality and category.
 */
async function textMatch(q: string): Promise<Prisma.PropertyWhereInput[]> {
  const contains = { contains: q, mode: "insensitive" as const };
  const [places, localities, categories] = await Promise.all([
    placeCounts(),
    prisma.locality.findMany({ where: { name: contains }, select: { id: true } }),
    prisma.category.findMany({ where: { name: contains }, select: { id: true } }),
  ]);
  const has = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const districts = Array.from(new Set(places.map((p) => p.district).filter(has)));
  const states = Array.from(new Set(places.map((p) => p.state).filter(has)));
  return [
    { name: contains },
    ...(/^\d+$/.test(q) ? [{ pincode: { contains: q } }] : []),
    ...(districts.length ? [{ district: { in: districts } }] : []),
    ...(states.length ? [{ state: { in: states } }] : []),
    ...(localities.length ? [{ localityId: { in: localities.map((l) => l.id) } }] : []),
    ...(categories.length ? [{ categoryId: { in: categories.map((c) => c.id) } }] : []),
  ];
}

export async function searchProperties(filters: SearchFilters): Promise<DbProperty[]> {
  const where: Prisma.PropertyWhereInput = { status: "APPROVED", ...VALID_NAME_WHERE };

  if (filters.q) where.OR = await textMatch(filters.q);
  if (filters.category) {
    where.categoryId = { in: await categoryIdsForSlug(filters.category) };
  }
  if (filters.state) where.state = filters.state;
  if (filters.city) where.district = filters.city;
  if (filters.locality && /^[0-9a-f-]{36}$/i.test(filters.locality)) {
    const top = filters.category ? await prisma.category.findUnique({ where: { slug: filters.category }, select: { slug: true, parent: { select: { slug: true } } } }) : null;
    where.AND = [await searchLocalityWhere(filters.locality, top?.parent?.slug ?? top?.slug ?? null)];
  }
  if (filters.verifiedOnly) {
    where.reviews = { some: { status: "APPROVED", proofs: { some: { status: "APPROVED" } } } };
  } else if (filters.reviewedOnly) {
    where.reviews = { some: { status: "APPROVED" } };
  }

  let nearOrder: Map<string, number> | null = null;
  if (filters.near) {
    const ids = await nearbyPropertyIds(filters.near.lat, filters.near.lng, filters.near.km);
    if (ids.length === 0) return [];
    nearOrder = new Map(ids.map((id, i) => [id, i]));
    where.id = { in: ids };
  }

  // Imported data puts tens of thousands of listings in a city, so only the
  // most-reviewed matches are loaded and ranked here.
  const plainOrder = filters.sort !== "newest" && filters.sort !== "nearest";
  const properties = plainOrder ? [] : await prisma.property.findMany({
    where,
    include: propertyInclude,
    orderBy: filters.sort === "newest" ? { createdAt: "desc" } : [{ reviews: { _count: "desc" } }, { name: "asc" }],
    // "Nearest" ranks in memory by distance, so load every nearby match.
    take: nearOrder && filters.sort === "nearest" ? undefined : SEARCH_LIMIT,
  });

  let results = plainOrder
    ? await listReviewedFirst(where, SEARCH_LIMIT, !!filters.minRating)
    : properties.filter((p) => isValidBusinessName(p.name)).map(hydrateProperty);

  if (filters.minRating) {
    results = results.filter((p) => p.overallRating >= filters.minRating!);
  }

  switch (filters.sort) {
    case "review_count_desc":
      results.sort((a, b) => b.approvedReviewCount - a.approvedReviewCount);
      break;
    case "newest":
      break; // already ordered by createdAt desc from the query
    case "nearest":
      if (nearOrder) {
        results.sort((a, b) => nearOrder!.get(a.id)! - nearOrder!.get(b.id)!);
        results = results.slice(0, SEARCH_LIMIT);
      }
      break;
    case "rating_desc":
    default:
      results.sort((a, b) => b.overallRating - a.overallRating);
  }

  return results;
}

export interface PopularCity extends MajorCity {
  /** Published listings across the city's districts. */
  propertyCount: number;
  /** The district with the most listings, used for the city's search link. */
  district: string;
}

/**
 * Home page "Popular cities": only the major cities in lib/cities.ts, never
 * small localities or sectors, with their published listing counts. A city
 * spread over several districts (Mumbai + Mumbai Suburban) is added up.
 */
export async function getPopularCities(limit = 12): Promise<PopularCity[]> {
  return (await popularCities()).slice(0, limit);
}

const popularCities = staleCache(10 * 60 * 1000, async (): Promise<PopularCity[]> => {
  const groups = await prisma.property.groupBy({
    by: ["state", "district"],
    where: { status: "APPROVED", ...VALID_NAME_WHERE },
    _count: { _all: true },
  });
  const byCity = new Map<string, PopularCity & { top: number }>();
  for (const g of groups) {
    const city = cityForDistrict(g.district, g.state);
    if (!city) continue;
    const entry = byCity.get(city.key) ?? { ...city, propertyCount: 0, district: g.district, top: 0 };
    entry.propertyCount += g._count._all;
    if (g._count._all > entry.top) {
      entry.top = g._count._all;
      entry.district = g.district;
    }
    byCity.set(city.key, entry);
  }
  return Array.from(byCity.values())
    .sort((a, b) => b.propertyCount - a.propertyCount)
    .map(({ top: _top, ...c }) => c);
});
