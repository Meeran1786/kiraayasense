import type { DbProperty } from "@/lib/db/properties";
import type { Hub, HubLink } from "@/lib/hubs";
import { categoryPlural } from "@/lib/categoryNouns";
import { HOW_RATINGS_WORK, topRated } from "@/lib/geo";

/**
 * English titles, summaries and answers for city and locality pages, built
 * only from what is listed on them. Search engines and AI answer engines
 * quote these, so each states a fact with its number.
 */

const num = (n: number) => n.toLocaleString("en-IN");
const lowerFirst = (s: string) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export function hubNoun(h: Hub): string {
  return h.type ? categoryPlural(h.type.slug) ?? h.type.name : h.top.name;
}

/** For use after a number or in a sentence: "PGs", "healthcare listings". */
function hubItems(h: Hub): string {
  const many = h.type && categoryPlural(h.type.slug);
  return many ? lowerFirst(many) : `${lowerFirst(hubNoun(h))} listings`;
}

/** "Gachibowli, Hyderabad", "Hyderabad" or "India". */
export function hubPlace(h: Hub): string {
  if (!h.city) return "India";
  return h.locality && h.locality.name !== h.city.name ? `${h.locality.name}, ${h.city.name}` : h.city.name;
}

export const hubHeading = (h: Hub) => `${hubNoun(h)} in ${hubPlace(h)}`;

export function hubTitle(h: Hub): string {
  const about = h.top.slug === "housing" ? "reviews, rent and ratings" : "reviews and ratings";
  return `${hubHeading(h)}: ${about} | KiraayaSense`;
}

interface HubFacts {
  listings: number;
  reviewed: number;
  /** The listings shown on the page, reviewed ones first. */
  results: DbProperty[];
  localities: HubLink[];
}

const ratingOf = (p: DbProperty) => `${p.name} (${p.overallRating.toFixed(1)}/5 from ${p.approvedReviewCount} review${p.approvedReviewCount === 1 ? "" : "s"})`;

/** The rent range across listings whose reviewers shared theirs. */
export function hubRent(results: DbProperty[]) {
  const rents = results.filter((p) => p.rentFromReviewers);
  if (!rents.length) return null;
  return { min: Math.min(...rents.map((p) => p.approxRentMin!)), max: Math.max(...rents.map((p) => p.approxRentMax!)), rents };
}

function rentLine(results: DbProperty[]): string {
  const r = hubRent(results);
  if (!r) return "";
  const { min, max, rents } = r;
  return ` Reviewers report monthly rent of ₹${num(min)} to ₹${num(max)} at ${rents.length === 1 ? rents[0].name : `${rents.length} of them`}.`;
}

export function hubSummary(h: Hub, f: HubFacts): string {
  const noun = hubItems(h);
  if (!f.listings) return `KiraayaSense has no ${noun} in ${hubPlace(h)} yet.`;
  const best = topRated(f.results, 1)[0];
  const reviewed = f.reviewed
    ? ` ${num(f.reviewed)} ${f.reviewed === 1 ? "has" : "have"} reviews.${best ? ` The highest rated is ${ratingOf(best)}.` : ""}`
    : " None has a review yet.";
  const areas = !h.locality && f.localities.length > 1 ? ` The most listings are in ${list(f.localities.slice(0, 3).map((l) => l.label))}.` : "";
  return `KiraayaSense lists ${num(f.listings)} ${noun} in ${h.locality?.area ? "and around " : ""}${hubPlace(h)}.${reviewed}${rentLine(f.results)}${areas} Every review is checked by a moderator, and reviews backed by a bill or UPI payment are marked Verified.`;
}

export function hubDescription(h: Hub, listings: number, reviewed: number): string {
  const noun = hubItems(h);
  const count = listings ? `${num(listings)} ${noun}` : noun;
  const reviews = reviewed ? ` ${num(reviewed)} reviewed so far.` : "";
  const what = h.top.slug === "housing" ? "deposits, food, safety and rent" : "service, value and honesty";
  return `Compare ${count} in ${hubPlace(h)} on ${what}.${reviews} Reviews are checked by moderators, and those backed by a bill or UPI payment are marked Verified.`;
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function hubFaq(h: Hub, f: HubFacts): { q: string; a: string }[] {
  if (!f.listings) return [];
  const subject = `${hubItems(h)} in ${hubPlace(h)}`;
  const best = topRated(f.results);
  return [
    {
      q: `Which ${subject} have the best reviews?`,
      a: best.length
        ? `The best rated on KiraayaSense: ${best.map(ratingOf).join(", ")}.`
        : `None of the ${subject} has a review on KiraayaSense yet.`,
    },
    {
      q: `How many ${subject} are on KiraayaSense?`,
      a: `${num(f.listings)}, of which ${num(f.reviewed)} ${f.reviewed === 1 ? "has" : "have"} reviews.`,
    },
    ...(!h.locality && f.localities.length > 1
      ? [{ q: `Which areas have the most ${subject}?`, a: `${list(f.localities.slice(0, 5).map((l) => `${l.label} (${num(l.count)})`))}.` }]
      : []),
    { q: "How are KiraayaSense ratings calculated?", a: HOW_RATINGS_WORK },
  ];
}
