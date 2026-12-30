"use client";

import { useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";
import type { FollowTarget } from "@/lib/follows";
import { useAuth } from "@/lib/authContext";
import { useT } from "@/lib/i18n/client";
import { clearPendingAction, setPendingAction, usePendingAction } from "@/lib/pendingAction";
import { SignInModal } from "@/components/auth/SignInModal";
import { brandGradient } from "@/lib/brand";

/**
 * "Get notified when new verified reviews are added" on a business, city or
 * locality page. Signed-out visitors are asked to sign in and are following
 * when they come back.
 */
export function FollowCta({ target, name, following }: { target: FollowTarget; name: string; following: boolean }) {
  const t = useT();
  const { user } = useAuth();
  const [on, setOn] = useState(following);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const action = `follow:${target.kind === "BUSINESS" ? target.propertyId : target.kind === "LOCALITY" ? target.localityId : target.district}`;

  const save = async (next: boolean) => {
    setBusy(true);
    setFailed(false);
    const res = await fetch("/api/me/follows", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, on: next }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) setOn(next);
    else setFailed(true);
  };
  usePendingAction(action, () => save(true));

  const click = () => {
    if (user) return save(!on);
    setPendingAction(action);
    setSignIn(true);
  };

  return (
    <div
      className="flex items-center gap-3 rounded-xl border px-4 py-3"
      style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
    >
      <BellRing size={18} className="hidden shrink-0 sm:block" style={{ color: "var(--ks-coral)" }} aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-[var(--ks-text)]">
        {t(target.kind === "BUSINESS" ? "follow.title" : "follow.titleArea", { name })}
        {failed && (
          <span role="alert" className="mt-0.5 block text-xs" style={{ color: "var(--ks-danger)" }}>
            {t("ask.error")}
          </span>
        )}
      </p>
      <button
        type="button"
        onClick={click}
        disabled={busy}
        aria-pressed={on}
        className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-bold disabled:opacity-60 ${on ? "border text-[var(--ks-text)]" : "text-slate-950"}`}
        style={on ? { borderColor: "var(--ks-border-strong)" } : { background: brandGradient }}
      >
        {busy ? <Loader2 size={14} className="animate-spin" /> : on ? <BellRing size={14} /> : <Bell size={14} />}
        {on ? t("follow.on") : t("follow.cta")}
      </button>
      <SignInModal
        isOpen={signIn}
        onClose={() => {
          setSignIn(false);
          clearPendingAction();
        }}
        reason={t("follow.signIn", { name })}
        googleCallbackUrl={typeof window === "undefined" ? undefined : window.location.href}
      />
    </div>
  );
}
