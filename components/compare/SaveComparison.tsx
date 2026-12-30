"use client";

import { useState } from "react";
import Link from "next/link";
import { BookmarkCheck, BookmarkPlus, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useT } from "@/lib/i18n/client";
import { clearPendingAction, setPendingAction, usePendingAction } from "@/lib/pendingAction";
import { SignInModal } from "@/components/auth/SignInModal";
import { brandGradient } from "@/lib/brand";

/** Comparing is open to everyone; keeping the comparison and getting alerts needs an account. */
export function SaveComparison({ ids, saved, priceAlerts }: { ids: string[]; saved: boolean; priceAlerts: boolean }) {
  const t = useT();
  const { user } = useAuth();
  const [done, setDone] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signIn, setSignIn] = useState(false);
  const action = `compare:${[...ids].sort().join(",")}`;

  const save = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/me/comparisons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) setDone(true);
    else setError(t("ask.error"));
  };
  usePendingAction(action, save);

  return (
    <div
      className="mt-5 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
      style={{ borderColor: "color-mix(in oklch, var(--ks-coral) 40%, transparent)", background: "var(--ks-bg-elevated)" }}
    >
      <p className="text-sm text-[var(--ks-text)]" role="status">
        {done ? t("save.saved") : t(priceAlerts ? "save.hintPrice" : "save.hintReviews")}
        {error && <span className="mt-0.5 block text-xs" style={{ color: "var(--ks-danger)" }}>{error}</span>}
      </p>
      {done ? (
        <Link href="/profile#following" className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold text-[var(--ks-text)]" style={{ borderColor: "var(--ks-border-strong)" }}>
          <BookmarkCheck size={16} style={{ color: "var(--ks-success)" }} /> {t("save.view")}
        </Link>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (user) return void save();
            setPendingAction(action);
            setSignIn(true);
          }}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-slate-950 disabled:opacity-60"
          style={{ background: brandGradient }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <BookmarkPlus size={16} />} {t("save.cta")}
        </button>
      )}
      <SignInModal
        isOpen={signIn}
        onClose={() => {
          setSignIn(false);
          clearPendingAction();
        }}
        reason={t("save.signIn")}
        googleCallbackUrl={typeof window === "undefined" ? undefined : window.location.href}
      />
    </div>
  );
}
