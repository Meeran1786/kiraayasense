import type { DbProperty } from "@/lib/db/properties";
import type { Hub, HubLink } from "@/lib/hubs";
import { HOW_RATINGS_WORK, topRated } from "@/lib/geo";

/**
 * English titles, summaries and answers for city and locality pages, built
 * only from what is listed on them. Search engines and AI answer engines
 * quote these, so each states a fact with its number.
 */

/** Plurals for names that take one; the rest ("Insurance", "Cleaning") read fine as they are. */
const PLURALS: Record<string, string> = {
  "housing-pg": "PGs",
  "housing-flat": "Flats and apartments",
  "housing-independent-house": "Independent houses",
  "housing-hostel": "Hostels",
  "housing-hotel-budget": "Budget hotels",
  "housing-hotel-luxury": "Luxury hotels",
  "housing-serviced-apartment": "Serviced apartments",
  "housing-co-living": "Co-living spaces",
  "education-school": "Schools",
  "education-college-university": "Colleges and universities",
  "education-coaching-institute": "Coaching institutes",
  "healthcare-hospital": "Hospitals",
  "healthcare-clinic": "Clinics",
  "healthcare-diagnostic-lab": "Diagnostic labs",
  "healthcare-pharmacy": "Pharmacies",
  "healthcare-veterinary-clinic": "Veterinary clinics",
  "food-hospitality-restaurant": "Restaurants",
  "food-hospitality-cafe": "Cafes",
  "food-hospitality-bakery": "Bakeries",
  "food-hospitality-sweet-shop": "Sweet shops",
  "food-hospitality-banquet-hall": "Banquet halls",
  "personal-care-salon-barber": "Salons and barbers",
  "personal-care-gym-fitness": "Gyms and fitness centres",
  "banking-finance-bank": "Banks",
  "automotive-dealership": "Vehicle dealerships",
  "automotive-service-centre": "Vehicle service centres",
  "ecommerce-retail-supermarket": "Supermarkets",
  "ecommerce-retail-electronics-store": "Electronics stores",
};

const num = (n: number) => n.toLocaleString("en-IN");
const lowerFirst = (s: string) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export function hubNoun(h: Hub): string {
  return h.type ? PLURALS[h.type.slug] ?? h.type.name : h.top.name;
}

/** For use after a number or in a sentence: "PGs", "healthcare listings". */
function hubItems(h: Hub): string {
  return h.type && PLURALS[h.type.slug] ? lowerFirst(PLURALS[h.type.slug]) : `${lowerFirst(hubNoun(h))} listings`;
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

function rentLine(results: DbProperty[]): string {
  const rents = results.filter((p) => p.rentFromReviewers);
  if (!rents.length) return "";
  const min = Math.min(...rents.map((p) => p.approxRentMin!));
  const max = Math.max(...rents.map((p) => p.approxRentMax!));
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
  return `KiraayaSense lists ${num(f.listings)} ${noun} in ${hubPlace(h)}.${reviewed}${rentLine(f.results)}${areas} Every review is checked by a moderator, and reviews backed by a bill or UPI payment are marked Verified.`;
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
