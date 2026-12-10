"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GitCompareArrows, X } from "lucide-react";
import { clearCompare, removeFromCompare, useCompareList } from "@/lib/compare";
import { brandGradient } from "@/lib/brand";
import { useT } from "@/lib/i18n/client";

/** Bottom bar listing what's picked for comparison, on every public page. */
export function CompareTray() {
  const t = useT();
  const list = useCompareList();
  const pathname = usePathname() ?? "";
  if (list.length === 0 || pathname.startsWith("/compare") || pathname.startsWith("/admin")) return null;

  return (
    <div className="fixed bottom-20 start-3 z-40 w-[min(26rem,calc(100vw-1.5rem))] print:hidden sm:bottom-5 sm:start-5">
      <div className="rounded-2xl border p-3 shadow-2xl" style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)" }}>
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ks-text)]">
            <GitCompareArrows size={14} style={{ color: "var(--ks-coral)" }} />
            {t("compare.trayTitle", { group: list[0].group })}
          </p>
          <button type="button" onClick={clearCompare} className="text-[11px] font-semibold text-[var(--ks-text-muted)] hover:underline">
            {t("compare.clear")}
          </button>
        </div>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {list.map((i) => (
            <li
              key={i.id}
              className="flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-[var(--ks-text)]"
              style={{ background: "var(--ks-bg-elevated-2)" }}
            >
              <span className="max-w-[9rem] truncate">{i.name}</span>
              <button
                type="button"
                onClick={() => removeFromCompare(i.id)}
                aria-label={t("compare.remove", { name: i.name })}
                className="text-[var(--ks-text-faint)] hover:text-[var(--ks-text)]"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
        {list.length >= 2 ? (
          <Link
            href={`/compare?ids=${list.map((i) => i.id).join(",")}`}
            className="mt-2.5 flex min-h-[40px] items-center justify-center rounded-xl text-sm font-bold text-slate-950"
            style={{ background: brandGradient }}
          >
            {t("compare.go", { n: list.length })}
          </Link>
        ) : (
          <p className="mt-2 text-[11px] text-[var(--ks-text-muted)]">{t("compare.pickOneMore")}</p>
        )}
      </div>
    </div>
  );
}
