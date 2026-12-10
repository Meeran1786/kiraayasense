"use client";

import { useState } from "react";
import { Check, GitCompareArrows } from "lucide-react";
import { addToCompare, removeFromCompare, replaceCompare, useCompareList, MAX_COMPARE, type CompareItem } from "@/lib/compare";
import { useT } from "@/lib/i18n/client";

/**
 * "Compare" check on a business card or page. Works inside a card link: a
 * tap toggles the listing instead of opening it.
 */
export function CompareToggle({ item, size = "sm" }: { item: CompareItem; size?: "sm" | "md" }) {
  const t = useT();
  const list = useCompareList();
  const [note, setNote] = useState<string | null>(null);
  const on = list.some((i) => i.id === item.id);

  const toggle = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setNote(null);
    if (on) return removeFromCompare(item.id);
    const r = addToCompare(item);
    if (r === "full") setNote(t("compare.full", { n: MAX_COMPARE }));
    if (r === "other-category") {
      // A different kind of business: start a fresh comparison with this one.
      replaceCompare(item);
      setNote(t("compare.restarted", { group: item.group }));
    }
  };

  const md = size === "md";
  return (
    <span className="relative inline-flex">
      <span
        role="checkbox"
        aria-checked={on}
        tabIndex={0}
        onClick={toggle}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(e)}
        className={`inline-flex cursor-pointer select-none items-center gap-1 rounded-full border font-semibold transition-colors ${
          md ? "min-h-[36px] px-3 text-xs" : "px-2 py-0.5 text-[11px]"
        }`}
        style={
          on
            ? { background: "var(--ks-text)", color: "var(--ks-bg)", borderColor: "var(--ks-text)" }
            : { borderColor: "var(--ks-border-strong)", color: "var(--ks-text-muted)" }
        }
      >
        {on ? <Check size={md ? 14 : 12} /> : <GitCompareArrows size={md ? 14 : 12} />}
        {on ? t("compare.added") : t("compare.add")}
      </span>
      {note && (
        <span
          role="status"
          className="absolute bottom-full start-0 z-30 mb-2 w-56 rounded-lg border p-2 text-[11px] leading-snug shadow-lg"
          style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)", color: "var(--ks-text)" }}
        >
          {note}
        </span>
      )}
    </span>
  );
}
