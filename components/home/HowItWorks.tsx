"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Coins, FileCheck2, Lock, MapPinned, Sparkles, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export interface RewardNumbers {
  verified: number;
  unverified: number;
  photo: number;
  details: number;
  helpfulMax: number;
  pointsPerPayout: number;
  payoutRupees: number;
  holdDays: number;
}

/**
 * The 3-step "How verification & rewards work" strip under the home hero,
 * with a pop-up that explains points. Point values come from lib/rewards.ts
 * through the page, so the pop-up never drifts from what is actually paid.
 */
export function HowItWorks({ rewards }: { rewards: RewardNumbers }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  const steps = [
    { icon: MapPinned, title: t("how.step1Title"), body: t("how.step1") },
    { icon: FileCheck2, title: t("how.step2Title"), body: t("how.step2"), note: t("how.private") },
    { icon: Coins, title: t("how.step3Title"), body: t("how.step3") },
  ];

  return (
    <section aria-labelledby="how-it-works" className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
      <div className="rounded-2xl border p-5 sm:p-6" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="how-it-works" className="text-sm font-semibold text-[var(--ks-text)]">
            {t("how.title")}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
            style={{ color: "var(--ks-coral)" }}
          >
            <Sparkles size={13} /> {t("how.rewardsLink")}
          </button>
        </div>
        <ol className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold"
                style={{ background: "color-mix(in oklch, var(--ks-coral) 16%, transparent)", color: "var(--ks-coral)" }}
                aria-hidden
              >
                <s.icon size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ks-text-faint)]">
                  {t("how.stepN", { n: i + 1 })}
                </p>
                <p className="text-sm font-semibold text-[var(--ks-text)]">{s.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--ks-text-muted)]">{s.body}</p>
                {s.note && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--ks-verified)" }}>
                    <Lock size={11} /> {s.note}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
      {open && <RewardsDialog rewards={rewards} onClose={() => setOpen(false)} />}
    </section>
  );
}

function RewardsDialog({ rewards, onClose }: { rewards: RewardNumbers; onClose: () => void }) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const rows = [
    t("rewardsInfo.verified", { n: rewards.verified }),
    t("rewardsInfo.unverified", { n: rewards.unverified, up: rewards.verified - rewards.unverified }),
    t("rewardsInfo.extras", { photo: rewards.photo, details: rewards.details, max: rewards.helpfulMax }),
    t("rewardsInfo.value", { points: rewards.pointsPerPayout.toLocaleString("en-IN"), rupees: rewards.payoutRupees, days: rewards.holdDays }),
    t("rewardsInfo.redeem"),
  ];

  // Portalled to <body> so it sits above the sticky header.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:px-4" role="dialog" aria-modal="true" aria-labelledby="rewards-info-title">
      <button type="button" aria-label={t("common.close")} className="absolute inset-0 bg-black/60" onClick={onClose} tabIndex={-1} />
      <div
        className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border p-5 sm:max-w-md sm:rounded-2xl"
        style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="rewards-info-title" className="text-base font-bold text-[var(--ks-text)]">
            {t("how.rewardsLink")}
          </h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-full p-1 text-[var(--ks-text-muted)] hover:bg-white/5">
            <X size={18} />
          </button>
        </div>
        <ul className="mt-3 flex flex-col gap-2.5">
          {rows.map((r) => (
            <li key={r} className="flex gap-2 text-sm leading-relaxed text-[var(--ks-text-muted)]">
              <Coins size={15} className="mt-0.5 shrink-0" style={{ color: "var(--ks-coral)" }} />
              <span>{r}</span>
            </li>
          ))}
        </ul>
        <p
          className="mt-4 rounded-lg p-3 text-xs font-medium leading-relaxed"
          style={{ background: "color-mix(in oklch, var(--ks-verified) 12%, transparent)", color: "var(--ks-text)" }}
        >
          {t("rewardsInfo.fair")}
        </p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
          <Link href="/profile/rewards" className="hover:underline" style={{ color: "var(--ks-coral)" }}>
            {t("rewardsInfo.myRewards")}
          </Link>
          <Link href="/how-we-count-reviews" className="hover:underline" style={{ color: "var(--ks-coral)" }}>
            {t("footer.howWeCount")}
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}
