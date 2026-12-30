"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Gift, Loader2, UserRoundCheck, UserRoundPlus } from "lucide-react";
import { hinglishMessage, type ReferralProgress } from "@/lib/referral";
import { localeInfo } from "@/lib/i18n/locales";
import { useT } from "@/lib/i18n/client";

/**
 * "Share & earn": the personal invite link, a ready WhatsApp message in the
 * site language or Hinglish, and the tracker toward the friends bonus. Shown
 * right after a review is posted (it loads its own data then) and on My
 * Rewards (`initial` from the server). `withProof` picks the message: it only
 * says "proof-backed review" when proof was attached.
 */
export function ReferralPanel({ initial, withProof = false }: { initial?: ReferralProgress; withProof?: boolean }) {
  const t = useT();
  const [data, setData] = useState<ReferralProgress | null>(initial ?? null);
  const [failed, setFailed] = useState(false);
  const [hinglish, setHinglish] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initial) return;
    let gone = false;
    fetch("/api/me/referral")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => !gone && setData(d))
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [initial]);

  if (failed) return <p className="py-4 text-sm text-[var(--ks-text-muted)]">{t("refer.loadFailed")}</p>;
  if (!data)
    return (
      <div className="flex justify-center py-10">
        <Loader2 size={20} className="animate-spin text-[var(--ks-text-muted)]" />
      </div>
    );

  const { url, reviewed, goal, joined, points, holdDays } = data;
  const message = hinglish ? hinglishMessage(withProof, url) : t(withProof ? "refer.msgProof" : "refer.msgPlain", { url });
  const done = Math.min(reviewed, goal);

  const copy = async () => {
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-start gap-2 text-lg font-bold leading-snug text-[var(--ks-text)]">
          <Gift size={20} className="mt-0.5 shrink-0" style={{ color: "var(--ks-coral)" }} /> {t("refer.title", { n: points.each })}
        </h2>
        <p className="mt-1 text-sm text-[var(--ks-text-muted)]">
          {t("refer.body", { n: points.each })} {t("refer.joinNote", { join: points.join, welcome: points.welcome })}
        </p>
      </div>

      <div className="rounded-2xl border p-4" style={{ borderColor: "color-mix(in oklch, var(--ks-coral) 40%, transparent)", background: "color-mix(in oklch, var(--ks-coral) 7%, var(--ks-bg-elevated))" }}>
        <p className="text-sm font-semibold text-[var(--ks-text)]">{t("refer.goal", { goal, n: points.milestone })}</p>
        <div className="mt-3 flex items-center" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={done} aria-label={t("refer.progress", { n: done, goal })}>
          {Array.from({ length: goal }, (_, i) => (
            <span key={i} className="flex flex-1 items-center">
              <Dot on={i < done}>{i < done ? <UserRoundCheck size={16} /> : <UserRoundPlus size={16} />}</Dot>
              <span className="h-1 flex-1" style={{ background: i < done ? "var(--ks-success)" : "var(--ks-border)" }} />
            </span>
          ))}
          <Dot on={done >= goal}>
            <Gift size={16} />
          </Dot>
        </div>
        <p className="mt-2 text-xs text-[var(--ks-text-muted)]">
          {done >= goal ? t("refer.unlocked", { n: points.each }) : t("refer.progress", { n: done, goal })}
          {joined > 0 && ` · ${t.n("refer.joined", joined)}`}
        </p>
      </div>

      <a
        href={`https://wa.me/?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-4 text-base font-bold text-slate-950"
        style={{ background: "#25D366" }}
      >
        <WhatsAppMark /> {t("refer.whatsapp")}
      </a>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[var(--ks-text-muted)]">{t("refer.message")}</p>
          <div className="flex gap-1" role="group" aria-label={t("lang.label")}>
            {[false, true].map((h) => (
              <button
                key={String(h)}
                type="button"
                aria-pressed={hinglish === h}
                onClick={() => setHinglish(h)}
                className="min-h-[32px] rounded-full border px-3 text-xs font-semibold"
                style={
                  hinglish === h
                    ? { background: "var(--ks-text)", color: "var(--ks-bg)", borderColor: "var(--ks-text)" }
                    : { borderColor: "var(--ks-border-strong)", color: "var(--ks-text-muted)" }
                }
              >
                {h ? "Hinglish" : localeInfo(t.locale).native}
              </button>
            ))}
          </div>
        </div>
        <p dir={hinglish ? "ltr" : undefined} className="break-words rounded-xl border px-3 py-2.5 text-sm leading-relaxed text-[var(--ks-text)]" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated-2)" }}>
          {message}
        </p>
        <div className="flex gap-2">
          <input
            readOnly
            dir="ltr"
            value={url}
            aria-label={t("refer.linkLabel")}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-xl border border-[var(--ks-border-strong)] bg-transparent px-3 text-sm text-[var(--ks-text)]"
          />
          <button type="button" onClick={copy} className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold text-[var(--ks-text)]" style={{ borderColor: "var(--ks-border-strong)" }}>
            {copied ? <Check size={15} style={{ color: "var(--ks-success)" }} /> : <Copy size={15} />} {copied ? t("refer.copied") : t("refer.copy")}
          </button>
        </div>
      </div>
      <p className="text-[11px] leading-relaxed text-[var(--ks-text-faint)]">{t("refer.rules", { days: holdDays })}</p>
    </div>
  );
}

function Dot({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2"
      style={on ? { background: "var(--ks-success)", borderColor: "var(--ks-success)", color: "var(--ks-bg)" } : { borderColor: "var(--ks-border-strong)", color: "var(--ks-text-faint)", background: "var(--ks-bg-elevated)" }}
    >
      {children}
    </span>
  );
}

function WhatsAppMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.7-6.1c-.3-.1-1.5-.8-1.8-.9-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.6.1a6.700 6.700 0 0 1-3.300-2.900c-.3-.4 0-.5.200-.8l.4-.5.300-.4v-.5l-.8-2c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.300-.8.8-1 1.700-.9 2.500.2 1.200.9 2.300 1 2.500.1.200 1.800 2.800 4.400 3.900 2.200.9 2.600.7 3.100.7.500-.1 1.500-.6 1.700-1.200.2-.6.2-1.100.200-1.200-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}
