import type { DbMetric, DbProperty } from "@/lib/db/properties";
import { categoryNoun } from "@/lib/categoryNouns";

/**
 * Plain-language summaries for GEO (generative engine optimisation): AI
 * answer engines quote short factual sentences, so every business page and
 * filtered list leads with one built from its own data. No marketing words,
 * nothing that isn't in the reviews.
 */

// Lower-cases a label for mid-sentence use, but leaves acronyms ("PG", "IT services") alone.
const lower = (s: string) => (/^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function propertySummary(p: DbProperty): string {
  const where = [p.locality, p.district, p.state].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
  const noun = categoryNoun(p.categorySlug);
  const intro = noun ? `${p.name} is ${noun} in ${where}.` : `${p.name}, in ${where}, is listed under ${p.categoryName}.`;
  if (p.approvedReviewCount === 0) {
    return `${intro} It has no reviews on KiraayaSense yet.`;
  }

  const verified =
    p.verifiedProofCount > 0
      ? `, ${p.verifiedProofCount === p.approvedReviewCount ? (p.approvedReviewCount === 1 ? "verified" : "all verified") : `${p.verifiedProofCount} verified`} with a bill or payment proof`
      : "";
  let text = `${intro} It is rated ${p.overallRating.toFixed(1)} out of 5 on KiraayaSense from ${plural(p.approvedReviewCount, "reviewer")}${verified}.`;

  const range = metricRange(p);
  if (range) {
    const { best, worst } = range;
    text += ` Reviewers rate it highest for ${lower(best.label)} (${best.average.toFixed(1)}) and lowest for ${lower(worst.label)} (${worst.average.toFixed(1)}).`;
  }
  const rent = rentText(p);
  if (rent) text += ` ${p.rentFromReviewers ? "Reviewers report rent of" : "Rent is listed at"} ${rent} a month.`;
  return text;
}

/** The best and worst rated areas, or null when reviewers don't tell them apart. */
export function metricRange(p: Pick<DbProperty, "metrics">): { best: DbMetric; worst: DbMetric } | null {
  const rated = [...p.metrics].sort((a, b) => b.average - a.average);
  const [best, worst] = [rated[0], rated[rated.length - 1]];
  return rated.length >= 2 && best.average > worst.average ? { best, worst } : null;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** "₹9,000–₹13,000", "₹9,000", or null when the rent isn't known. */
export function rentText(p: Pick<DbProperty, "isHousing" | "categorySlug" | "approxRentMin" | "approxRentMax">): string | null {
  // Hotels charge by the night.
  if (!p.isHousing || p.categorySlug.startsWith("housing-hotel") || p.approxRentMin === null || p.approxRentMax === null) return null;
  return p.approxRentMin === p.approxRentMax ? rupees(p.approxRentMin) : `${rupees(p.approxRentMin)}–${rupees(p.approxRentMax)}`;
}

/**
 * Three or four questions people ask about a business, answered from its
 * reviews. One with no data behind it is left out, never answered with a guess.
 */
export function propertyFaq(p: DbProperty): { q: string; a: string }[] {
  if (p.approvedReviewCount === 0) return [];
  const faq: { q: string; a: string }[] = [];
  const reviews = plural(p.approvedReviewCount, "review");

  const rent = rentText(p);
  if (rent) {
    faq.push({
      q: `What is the monthly rent at ${p.name}?`,
      a: p.rentFromReviewers
        ? `Reviewers report paying ${rent} a month. Room type and sharing change the price, so confirm it with the owner.`
        : `It is listed at ${rent} a month. Confirm the current price with the owner.`,
    });
  }

  const deposit = p.metrics.find((m) => m.key === "TRANSPARENCY" && /deposit/i.test(m.label));
  if (p.depositReturned.total || deposit) {
    const said = p.depositReturned.total
      ? `${p.depositReturned.yes} of ${plural(p.depositReturned.total, "reviewer")} who answered said the deposit was returned in full.`
      : "";
    const rated = deposit ? `Reviewers rate ${p.name} ${deposit.average.toFixed(1)} out of 5 for ${lower(deposit.label)}, from ${plural(deposit.count, "rating")}.` : "";
    faq.push({ q: `Does ${p.name} return the security deposit?`, a: [said, rated, said ? "" : "No reviewer has said yet whether theirs was returned."].filter(Boolean).join(" ") });
  }

  const range = metricRange(p);
  if (range) {
    faq.push({
      q: `What do reviewers like and dislike about ${p.name}?`,
      a: `They rate it highest for ${lower(range.best.label)} (${range.best.average.toFixed(1)} out of 5) and lowest for ${lower(range.worst.label)} (${range.worst.average.toFixed(1)}).`,
    });
  }

  const [n, v] = [p.approvedReviewCount, p.verifiedProofCount];
  const backed = "backed by a bill, invoice or UPI payment that a moderator checked";
  const verified = v === 0 ? "Not yet: none has a bill, invoice or UPI payment that a moderator checked." : v === n ? `Yes. ${n === 1 ? "Its one review is" : `All ${n} are`} ${backed}.` : `${v} of ${n} ${v === 1 ? "is" : "are"} ${backed}.`;
  faq.push({ q: `Are the reviews of ${p.name} on KiraayaSense verified?`, a: `${verified} Every review is read by a moderator before it is published.` });

  if (faq.length < 4) {
    faq.unshift({ q: `What is ${p.name} rated?`, a: `${p.overallRating.toFixed(1)} out of 5 on KiraayaSense, from ${reviews}.` });
  }
  return faq;
}

/** Up to `n` best-rated listings that actually have reviews. */
export function topRated(results: DbProperty[], n = 3): DbProperty[] {
  return results
    .filter((p) => p.approvedReviewCount > 0)
    .sort((a, b) => b.overallRating - a.overallRating || b.approvedReviewCount - a.approvedReviewCount)
    .slice(0, n);
}

export const HOW_RATINGS_WORK =
  "Ratings on KiraayaSense come only from signed-in reviewers, and every review is checked by a moderator first. " +
  "A business's score is a weighted average of each reviewer's latest overall rating: reviews backed by a bill, invoice or UPI payment are marked Verified and count fully, " +
  "and unverified reviews count for less (half, or a quarter from brand-new accounts). " +
  "Points for reviewers never depend on the rating they give. Details: https://kiraayasense.com/how-we-count-reviews";
