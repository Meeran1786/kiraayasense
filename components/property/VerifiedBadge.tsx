"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useT } from "@/lib/i18n/client";

/**
 * The "Verified via Bill / UPI" shield. Hover, focus or tap shows what it
 * means. Works inside a card link: a tap opens the explanation instead of
 * following the link.
 */
export function VerifiedBadge({
  count,
  size = "sm",
}: {
  /** On business cards: how many reviewers are verified ("3 verified"). Leave out on a single review. */
  count?: number;
  size?: "sm" | "md";
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen((o) => !o);
  };

  const md = size === "md";
  return (
    <span
      ref={ref}
      className="group relative inline-flex shrink-0"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <span
        role="button"
        tabIndex={0}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(e)}
        className={`inline-flex cursor-help items-center gap-1 rounded-full border font-semibold ${
          md ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]"
        }`}
        style={{
          color: "var(--ks-verified)",
          borderColor: "color-mix(in oklch, var(--ks-verified) 45%, transparent)",
          background: "color-mix(in oklch, var(--ks-verified) 14%, transparent)",
        }}
      >
        <ShieldCheck size={md ? 14 : 12} strokeWidth={2.25} fill="color-mix(in oklch, var(--ks-verified) 30%, transparent)" />
        {count !== undefined ? t("verified.count", { n: count }) : t("verified.badge")}
      </span>
      {open && (
        <span
          id={id}
          role="tooltip"
          className="absolute bottom-full end-0 z-30 mb-2 w-64 max-w-[80vw] rounded-lg border p-3 text-start text-xs font-normal leading-relaxed shadow-lg"
          style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)", color: "var(--ks-text)" }}
        >
          <span className="mb-1 flex items-center gap-1 font-semibold" style={{ color: "var(--ks-verified)" }}>
            <ShieldCheck size={13} /> {t("verified.badge")}
          </span>
          {t("verified.tip")}
        </span>
      )}
    </span>
  );
}
