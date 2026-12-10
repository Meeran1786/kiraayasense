import Link from "next/link";
import { Award, PenLine, ShieldCheck } from "lucide-react";
import { brandGradient } from "@/lib/brand";
import { getT } from "@/lib/i18n/server";

/**
 * Shown instead of "No reviews yet" on a business with no approved reviews:
 * a reason to be first (Pioneer bonus, lib/rewards.ts) and a button that
 * opens the review form right here (WriteReviewGate reacts to ?startReview=1).
 */
export function FirstReviewCard({ name, pioneerPoints, isHousing }: { name: string; pioneerPoints: number; isHousing: boolean }) {
  const t = getT();
  return (
    <div
      className="rounded-2xl border p-5 sm:p-6"
      style={{
        borderColor: "color-mix(in oklch, var(--ks-coral) 40%, transparent)",
        background: "linear-gradient(160deg, color-mix(in oklch, var(--ks-coral) 10%, var(--ks-bg-elevated)), var(--ks-bg-elevated))",
      }}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
          style={{ background: "color-mix(in oklch, var(--ks-coral) 18%, transparent)", color: "var(--ks-coral)" }}
          aria-hidden
        >
          <Award size={22} />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-bold text-[var(--ks-text)]">
            {t(isHousing ? "first.titleHousing" : "first.title", { name })}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-[var(--ks-text-muted)]">{t("first.body", { n: pioneerPoints })}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Link
              href="?startReview=1#reviews"
              scroll={false}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-bold text-slate-950"
              style={{ background: brandGradient }}
            >
              <PenLine size={16} /> {t("first.cta")}
            </Link>
            <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--ks-verified)" }}>
              <ShieldCheck size={14} /> {t("first.proofNote")}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
