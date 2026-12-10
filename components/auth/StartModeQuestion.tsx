"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, PenLine, Store, X } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useMode } from "@/lib/modeContext";
import { isBusinessPath, type AppMode } from "@/lib/mode";
import { useT } from "@/lib/i18n/client";
import { brand } from "@/lib/brand";

/** Pages that already say why the person signed in, so we don't ask. */
function impliedMode(pathname: string, search: string): AppMode | null {
  if (isBusinessPath(pathname) || /^\/property\/[^/]+\/claim\/?$/.test(pathname)) return "business";
  if (new URLSearchParams(search).get("startReview") === "1") return "customer";
  return null;
}

/**
 * Asked once, right after a new account's first Google sign-in: "I'm here to
 * write reviews" or "I own a business". The answer sets the starting
 * Customer/Business mode (lib/mode.ts) and is saved on the account
 * (users.startMode), so it is never asked again on any device. It changes no
 * permissions, and the header switch still changes the mode at any time.
 *
 * Accounts that existed before this was added were given an answer by
 * migration 0015, so they are never asked. A person who signed in from a
 * claim page or from "Write a review" is not asked either: that page already
 * says which one they are.
 */
export function StartModeQuestion() {
  const { user, refresh } = useAuth();
  const { setMode } = useMode();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const t = useT();
  const [busy, setBusy] = useState<AppMode | null>(null);
  const [done, setDone] = useState(false);
  // Read before WriteReviewGate strips ?startReview=1 from the URL.
  const initialSearch = useRef(typeof window !== "undefined" ? window.location.search : "");

  const save = useCallback(
    async (m: AppMode) => {
      setMode(m);
      setDone(true);
      await fetch("/api/me/start-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: m }),
      }).catch(() => null);
      await refresh().catch(() => null);
    },
    [setMode, refresh]
  );

  const ask = !!user?.needsStartMode && !done && !pathname.startsWith("/admin");
  const implied = ask ? impliedMode(pathname, initialSearch.current) : null;

  useEffect(() => {
    if (implied) save(implied);
  }, [implied, save]);

  if (!ask || implied) return null;

  const choose = async (m: AppMode) => {
    setBusy(m);
    await save(m);
    setBusy(null);
    // Business: the owner dashboard, which offers to claim or add a listing.
    if (m === "business") router.push("/owner");
    router.refresh();
  };

  const options = [
    { value: "customer" as const, icon: PenLine, title: t("start.reviewer"), hint: t("start.reviewerHint"), color: "var(--ks-text)" },
    { value: "business" as const, icon: Store, title: t("start.business"), hint: t("start.businessHint"), color: "var(--ks-coral)" },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center px-4 pb-4 sm:items-center sm:pb-0" role="dialog" aria-modal="true" aria-labelledby="start-mode-title">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative w-full max-w-md rounded-2xl border p-6 shadow-xl"
        style={{ background: "var(--ks-bg-elevated)", borderColor: "var(--ks-border)" }}
      >
        <button
          type="button"
          onClick={() => choose("customer")}
          disabled={!!busy}
          className="absolute end-4 top-4 rounded-full p-1.5 text-[var(--ks-text-muted)] transition-colors hover:bg-white/10"
          aria-label={t("start.later")}
          title={t("start.later")}
        >
          <X size={18} />
        </button>

        <h2 id="start-mode-title" className="pe-8 text-lg font-bold text-[var(--ks-text)]">
          {t("start.title")}
        </h2>
        <p className="mt-1 text-sm text-[var(--ks-text-muted)]">{t("start.body")}</p>

        <div className="mt-5 flex flex-col gap-3">
          {options.map(({ value, icon: Icon, title, hint, color }) => (
            <button
              key={value}
              type="button"
              onClick={() => choose(value)}
              disabled={!!busy}
              className="flex w-full items-start gap-3 rounded-xl border p-4 text-start transition-colors hover:bg-white/5 disabled:opacity-60"
              style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated-2)" }}
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                style={{ background: value === "business" ? "var(--ks-coral)" : "var(--ks-text)", color: "var(--ks-bg)" }}
              >
                {busy === value ? <Loader2 size={18} className="animate-spin" /> : <Icon size={18} />}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold" style={{ color }}>
                  {title}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--ks-text-muted)]">{hint}</span>
              </span>
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs" style={{ color: "var(--ks-text-faint)" }}>
          <span style={{ color: brand.success }}>●</span> {t("start.switchHint")}
        </p>
      </div>
    </div>
  );
}
