"use client";

import { useState } from "react";
import { Building2, Home } from "lucide-react";

/** Up to two letters for the fallback tile: "Sri Sai PG" → "SS", "ओम" → "ओ". */
function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const letters = words.slice(0, 2).map((w) => Array.from(w)[0] ?? "");
  return letters.join("").toUpperCase();
}

/**
 * The listing's cover: its newest approved review photo when there is one,
 * otherwise a deterministic tinted tile with the business's initials. Never a
 * stock photo, which would misrepresent a real address. A photo that fails to
 * load falls back to the tile too, so cards never show a broken image.
 */
export function PropertyThumb({
  tone,
  name,
  className,
  src,
  housing,
}: {
  tone: string;
  name: string;
  className?: string;
  src?: string;
  /** Shows a home icon instead of a building on the fallback tile. */
  housing?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`overflow-hidden ${className ?? ""}`} style={{ background: "var(--ks-bg-elevated-2)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- user uploads served by nginx */}
        <img
          src={src}
          alt={`Photo of ${name}`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  const Icon = housing ? Home : Building2;
  const letters = initials(name);
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${className ?? ""}`}
      // Mid-to-deep tint of the listing's tone, dark enough for white initials in both themes.
      style={{ background: `linear-gradient(150deg, ${tone}, color-mix(in oklch, ${tone} 45%, black))` }}
      role="img"
      aria-label={name}
    >
      {/* Soft pattern so the tile reads as a deliberate cover, not a missing image. */}
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.12]"
        style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "14px 14px" }}
      />
      <div className="relative flex flex-col items-center gap-1">
        <span
          aria-hidden
          className="flex h-12 w-12 items-center justify-center rounded-full border text-base font-bold tracking-wide text-white"
          style={{ borderColor: "rgb(255 255 255 / 0.35)", background: "rgb(255 255 255 / 0.12)" }}
        >
          {letters || <Icon size={22} strokeWidth={1.75} />}
        </span>
        {letters && <Icon aria-hidden size={14} strokeWidth={1.75} className="text-white/60" />}
      </div>
    </div>
  );
}
