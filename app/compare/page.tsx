import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, GitCompareArrows, MapPin, Minus, PenLine, Star } from "lucide-react";
import { getPropertyById, type DbProperty } from "@/lib/db/properties";
import { PropertyThumb } from "@/components/property/PropertyThumb";
import { RatingBadge } from "@/components/property/RatingBadge";
import { VerifiedBadge } from "@/components/property/VerifiedBadge";
import { Footer } from "@/components/layout/Footer";
import { MAX_COMPARE } from "@/lib/compare-limits";
import { brand, brandGradient } from "@/lib/brand";
import { SaveComparison } from "@/components/compare/SaveComparison";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getT } from "@/lib/i18n/server";

// A personal, ad-hoc view: never worth indexing.
export const metadata: Metadata = { title: "Compare — KiraayaSense", robots: { index: false, follow: true } };
export const dynamic = "force-dynamic";

const ID = /^[0-9a-f-]{36}$/i;

/**
 * Side-by-side view of 2–3 listings picked with the Compare toggle
 * (lib/compare.ts): the overall score, how many reviewers are verified, and
 * each rating question the category asks (food, deposit refund, doctors...),
 * so the best value in each row stands out.
 */
export default async function ComparePage({ searchParams }: { searchParams: { ids?: string } }) {
  const t = getT();
  const ids = Array.from(new Set((searchParams.ids ?? "").split(",").filter((id) => ID.test(id)))).slice(0, MAX_COMPARE);
  const found = (await Promise.all(ids.map((id) => getPropertyById(id)))).filter((p): p is DbProperty => !!p);

  if (found.length < 2) {
    return (
      <main style={{ background: brand.navy, minHeight: "100vh" }}>
        <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
          <GitCompareArrows size={32} className="mx-auto" style={{ color: "var(--ks-coral)" }} />
          <h1 className="mt-3 text-xl font-bold text-[var(--ks-text)]">{t("compare.title")}</h1>
          <p className="mt-2 text-sm text-[var(--ks-text-muted)]">{t("compare.empty")}</p>
          <Link href="/search?category=housing" className="mt-5 inline-flex rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950" style={{ background: brandGradient }}>
            {t("compare.browse")}
          </Link>
        </div>
        <Footer />
      </main>
    );
  }

  const session = await getServerSession(authOptions);
  const key = found.map((p) => p.id).sort().join(",");
  const saved = session?.user?.id
    ? !!(await prisma.savedComparison.findUnique({ where: { userId_key: { userId: session.user.id, key } }, select: { id: true } }))
    : false;

  // One row per rating question any of them has, most-answered first.
  const metricRows = new Map<string, { label: string; total: number }>();
  for (const p of found)
    for (const m of p.metrics) {
      const row = metricRows.get(m.key) ?? { label: m.label, total: 0 };
      row.total += m.count;
      metricRows.set(m.key, row);
    }
  const metricKeys = Array.from(metricRows.entries()).sort((a, b) => b[1].total - a[1].total);
  const best = (values: (number | null)[]) => {
    const nums = values.filter((v): v is number => v !== null && v > 0);
    return nums.length > 1 ? Math.max(...nums) : null;
  };
  const cols = `minmax(8rem, 11rem) repeat(${found.length}, minmax(11rem, 1fr))`;
  const anyHousing = found.some((p) => p.isHousing);

  const Row = ({ label, cells, hint }: { label: string; cells: React.ReactNode[]; hint?: string }) => (
    <div role="row" className="grid border-t" style={{ gridTemplateColumns: cols, borderColor: "var(--ks-border)" }}>
      <div role="rowheader" className="sticky start-0 z-10 px-3 py-3 text-xs font-semibold text-[var(--ks-text-muted)]" style={{ background: "var(--ks-bg-elevated)" }}>
        {label}
        {hint && <span className="mt-0.5 block text-[10px] font-normal text-[var(--ks-text-faint)]">{hint}</span>}
      </div>
      {cells.map((c, i) => (
        <div role="cell" key={i} className="px-3 py-3 text-sm text-[var(--ks-text)]">
          {c}
        </div>
      ))}
    </div>
  );
  const dash = <Minus size={14} className="text-[var(--ks-text-faint)]" aria-label={t("compare.noData")} />;
  const Score = ({ value, isBest }: { value: number | null; isBest: boolean }) =>
    value === null || value === 0 ? (
      dash
    ) : (
      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: isBest ? "var(--ks-verified)" : undefined }}>
        <Star size={13} fill="currentColor" strokeWidth={0} style={{ color: isBest ? "var(--ks-verified)" : brand.coral }} />
        {value.toFixed(1)}
        {isBest && <span className="ms-1 rounded px-1 text-[10px] font-bold uppercase" style={{ background: "color-mix(in oklch, var(--ks-verified) 16%, transparent)" }}>{t("compare.best")}</span>}
      </span>
    );

  const overallBest = best(found.map((p) => (p.approvedReviewCount ? p.overallRating : null)));
  const verifiedBest = best(found.map((p) => p.verifiedProofCount));

  return (
    <main style={{ background: brand.navy, minHeight: "100vh" }}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <h1 className="flex items-center gap-2 text-xl font-bold text-[var(--ks-text)]">
          <GitCompareArrows size={20} style={{ color: "var(--ks-coral)" }} /> {t("compare.title")}
        </h1>
        <p className="mt-1 text-sm text-[var(--ks-text-muted)]">{t("compare.subtitle")}</p>
        {/* Rent is the only price we hold, so only housing promises price alerts. */}
        <SaveComparison ids={found.map((p) => p.id)} saved={saved} priceAlerts={found.some((p) => p.isHousing)} />

        <div className="mt-6 overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
          <div role="table" aria-label={t("compare.title")} className="min-w-max">
            <div role="row" className="grid" style={{ gridTemplateColumns: cols }}>
              <div className="sticky start-0 z-10" style={{ background: "var(--ks-bg-elevated)" }} />
              {found.map((p) => (
                <div role="columnheader" key={p.id} className="p-3">
                  <Link href={`/property/${p.id}`} className="group block">
                    <PropertyThumb tone={p.heroTone} name={p.name} src={p.photos[0]} housing={p.isHousing} className="h-24 w-full rounded-lg" />
                    <p className="mt-2 text-sm font-bold text-[var(--ks-text)] group-hover:underline">{p.name}</p>
                  </Link>
                  <p className="text-xs text-[var(--ks-text-muted)]">{p.categoryName}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--ks-text-faint)]">
                    <MapPin size={11} /> {p.locality}, {p.district}
                  </p>
                </div>
              ))}
            </div>

            <Row
              label={t("compare.overall")}
              hint={t("compare.overallHint")}
              cells={found.map((p) =>
                p.approvedReviewCount ? (
                  <span className="inline-flex items-center gap-2">
                    <RatingBadge rating={p.overallRating} />
                    {overallBest !== null && p.overallRating === overallBest && (
                      <span className="text-[10px] font-bold uppercase" style={{ color: "var(--ks-verified)" }}>{t("compare.best")}</span>
                    )}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--ks-text-faint)]">{t("compare.noReviews")}</span>
                )
              )}
            />
            <Row label={t("compare.reviews")} cells={found.map((p) => t.n("count.review", p.approvedReviewCount))} />
            <Row
              label={t("compare.verified")}
              cells={found.map((p) =>
                p.verifiedProofCount > 0 ? (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <VerifiedBadge count={p.verifiedProofCount} />
                    {verifiedBest !== null && p.verifiedProofCount === verifiedBest && (
                      <span className="text-[10px] font-bold uppercase" style={{ color: "var(--ks-verified)" }}>{t("compare.best")}</span>
                    )}
                  </span>
                ) : (
                  dash
                )
              )}
            />
            {metricKeys.map(([key, row]) => {
              const values = found.map((p) => p.metrics.find((m) => m.key === key)?.average ?? null);
              const top = best(values);
              return <Row key={key} label={row.label} cells={values.map((v, i) => <Score key={i} value={v} isBest={top !== null && v === top} />)} />;
            })}
            {anyHousing && (
              <Row
                label={t("compare.rent")}
                hint={t("prop.perMonth")}
                cells={found.map((p) =>
                  p.approxRentMin !== null && p.approxRentMax !== null
                    ? `₹${p.approxRentMin.toLocaleString("en-IN")}–${p.approxRentMax.toLocaleString("en-IN")}`
                    : dash
                )}
              />
            )}
            <Row
              label={t("compare.owner")}
              cells={found.map((p) =>
                p.ownerVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--ks-verified)" }}>
                    <BadgeCheck size={14} /> {t("compare.ownerYes")}
                  </span>
                ) : (
                  dash
                )
              )}
            />
            <Row
              label=""
              cells={found.map((p) => (
                <Link
                  key={p.id}
                  href={`/property/${p.id}?startReview=1`}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  style={{ color: "var(--ks-coral)" }}
                >
                  <PenLine size={13} /> {t("gate.write")}
                </Link>
              ))}
            />
          </div>
        </div>
        <p className="mt-3 text-[11px] text-[var(--ks-text-faint)]">{t("compare.footnote")}</p>
      </div>
      <Footer />
    </main>
  );
}
