"use client";

import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { LOCALES, LOCALE_COOKIE, localeInfo, isLocale } from "@/lib/i18n/locales";
import { useT } from "@/lib/i18n/client";

/** Site language picker. Stores the choice in a cookie for a year and re-renders the page. `compact`: just the icon on phones. */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const router = useRouter();

  function choose(code: string) {
    if (!isLocale(code)) return;
    document.cookie = `${LOCALE_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    // Flip direction at once so Urdu doesn't flash left-to-right before the refresh lands.
    document.documentElement.lang = code;
    document.documentElement.dir = localeInfo(code).dir;
    router.refresh();
  }

  return (
    <label
      className={`relative flex items-center gap-1 rounded-full border text-xs text-[var(--ks-text-muted)] ${compact ? "h-8 w-8 shrink-0 justify-center sm:h-auto sm:w-auto sm:px-2 sm:py-1" : "px-1.5 py-1 min-[390px]:px-2"}`}
      style={{ borderColor: "var(--ks-border-strong)" }}
      title={t("lang.label")}
    >
      <Languages size={14} aria-hidden className={compact ? "" : "hidden sm:block"} />
      <span className="sr-only">{t("lang.label")}</span>
      <select
        value={t.locale}
        onChange={(e) => choose(e.target.value)}
        // Compact on phones: an invisible select over the icon, so a tap still opens the list.
        className={`cursor-pointer bg-transparent text-xs text-[var(--ks-text)] focus:outline-none sm:max-w-[5.5rem] ${
          compact ? "absolute inset-0 h-full w-full opacity-0 sm:static sm:h-auto sm:w-auto sm:opacity-100" : "max-w-[3.5rem] min-[390px]:max-w-[4.5rem]"
        }`}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code} title={l.english} className="bg-[var(--ks-bg-elevated)]">
            {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}
