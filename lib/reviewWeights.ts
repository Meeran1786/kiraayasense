/**
 * How much each review counts toward a business's overall score. The rules
 * are public: app/how-we-count-reviews/page.tsx explains them, so change
 * both together.
 *
 * - Verified (a moderator approved a bill, receipt or payment proof): 1
 * - Unverified, from a reviewer with a track record: 0.5
 * - Unverified, from a brand-new account: 0.25
 * - Waiting for moderation, or suspended after reports: 0 (not shown at all)
 *
 * Only each reviewer's latest visit counts, and only approved reviews.
 */
export const WEIGHTS = { VERIFIED: 1, ESTABLISHED: 0.5, NEW_ACCOUNT: 0.25 } as const;
/** An account this old (at the time of the review) has a track record. */
export const ESTABLISHED_ACCOUNT_DAYS = 30;

export function reviewWeight(r: {
  verified: boolean;
  /** The reviewer's approved reviews on the whole site, this one included. */
  approvedReviewsByUser: number;
  accountCreatedAt: Date;
  reviewCreatedAt: Date;
}): number {
  if (r.verified) return WEIGHTS.VERIFIED;
  const ageDays = (r.reviewCreatedAt.getTime() - r.accountCreatedAt.getTime()) / 86_400_000;
  const established = r.approvedReviewsByUser >= 2 || ageDays >= ESTABLISHED_ACCOUNT_DAYS;
  return established ? WEIGHTS.ESTABLISHED : WEIGHTS.NEW_ACCOUNT;
}

export function weightedAverage(rows: { stars: number; weight: number }[]): number {
  const total = rows.reduce((a, r) => a + r.weight, 0);
  return total > 0 ? rows.reduce((a, r) => a + r.stars * r.weight, 0) / total : 0;
}
