import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { ESTABLISHED_ACCOUNT_DAYS, WEIGHTS, weightedAverage } from "@/lib/reviewWeights";
import { POINTS } from "@/lib/rewards";

export const metadata = {
  title: "How we count reviews — KiraayaSense",
  description:
    "Every honest review counts toward a business's score on KiraayaSense. Reviews backed by a bill, receipt or payment proof count the most. Here is exactly how the score is worked out.",
  alternates: { canonical: "/how-we-count-reviews" },
};

// The worked example, computed with the same code the site uses.
const EXAMPLE = [
  { label: "39 verified reviews averaging 4.4", count: 39, stars: 4.4, weight: WEIGHTS.VERIFIED },
  { label: "6 unverified reviews from regular reviewers averaging 3.5", count: 6, stars: 3.5, weight: WEIGHTS.ESTABLISHED },
  { label: "3 unverified reviews from new accounts averaging 3.0", count: 3, stars: 3.0, weight: WEIGHTS.NEW_ACCOUNT },
];
const rows = EXAMPLE.flatMap((g) => Array.from({ length: g.count }, () => ({ stars: g.stars, weight: g.weight })));
const weighted = weightedAverage(rows).toFixed(1);
const plain = weightedAverage(rows.map((r) => ({ stars: r.stars, weight: 1 }))).toFixed(1);
const fraction = (w: number) => (w === 1 ? "Full (1)" : w === 0.5 ? "Half (0.5)" : w === 0.25 ? "Quarter (0.25)" : String(w));

export default function HowWeCountReviewsPage() {
  return (
    <LegalPage title="How we count reviews" updated="10 December 2026">
      <p>
        Every honest review counts toward a business&apos;s score. Reviews backed by proof count the most, so a handful of
        one-off reviews can&apos;t push a score up or down on their own.
      </p>

      <h2>Verified and Unverified</h2>
      <ul>
        <li>
          <strong className="text-[var(--ks-text)]">Verified</strong>: the reviewer uploaded a bill, receipt, rent agreement or
          payment screenshot, and our team checked that it matches the business.
        </li>
        <li>
          <strong className="text-[var(--ks-text)]">Unverified</strong>: the review passed our moderation, but no proof has
          been added yet.
        </li>
      </ul>
      <p>Proof is seen only by our moderators. We never show it publicly or share it with the business.</p>

      <h2>How much each review counts</h2>
      <p>A business&apos;s score is a weighted average of its reviewers&apos; overall star ratings:</p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <tbody>
            {[
              ["Verified review", fraction(WEIGHTS.VERIFIED)],
              [`Unverified, from a reviewer with a track record (another approved review, or an account over ${ESTABLISHED_ACCOUNT_DAYS} days old)`, fraction(WEIGHTS.ESTABLISHED)],
              ["Unverified, from a brand-new account", fraction(WEIGHTS.NEW_ACCOUNT)],
              ["Waiting for moderation, or hidden after reports", "Not counted until checked"],
            ].map(([who, weight]) => (
              <tr key={who} className="border-b" style={{ borderColor: "var(--ks-border)" }}>
                <td className="py-2 pr-4">{who}</td>
                <td className="whitespace-nowrap py-2 text-right font-semibold text-[var(--ks-text)]">{weight}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>An example</h2>
      <p>A coaching institute has 48 reviews:</p>
      <ul>
        {EXAMPLE.map((g) => (
          <li key={g.label}>{g.label}</li>
        ))}
      </ul>
      <p>
        Its score is <strong className="text-[var(--ks-text)]">{weighted}</strong>. A plain average would give {plain}. The page
        shows it as <strong className="text-[var(--ks-text)]">{weighted} ★ · 48 reviews (39 verified, 9 unverified)</strong>.
      </p>

      <h2>Other rules</h2>
      <ul>
        <li>Only each reviewer&apos;s latest visit counts toward the score. Earlier visits stay visible as history.</li>
        <li>Adding proof later turns a review Verified once our team checks it, and the score updates straight away.</li>
        <li>
          The optional detail ratings (like Safety, Hygiene or Deposit refund) are shown separately and don&apos;t change the
          overall score.
        </li>
        <li>
          Points never depend on the stars you give: a verified review earns {POINTS.VERIFIED_REVIEW} points and one without
          proof earns {POINTS.UNVERIFIED_REVIEW}, whether it is 1 star or 5.
        </li>
        <li>
          Businesses can&apos;t pay to remove, hide or reorder reviews. They can reply, or <Link href="/terms">report a review</Link>{" "}
          that breaks our rules.
        </li>
      </ul>
    </LegalPage>
  );
}
