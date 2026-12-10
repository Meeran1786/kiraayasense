import Link from "next/link";
import { MapPin } from "lucide-react";
import { PropertyThumb } from "./PropertyThumb";
import { RatingBadge } from "./RatingBadge";
import { VerifiedBadge } from "./VerifiedBadge";
import type { DbProperty } from "@/lib/db/properties";
import { getT } from "@/lib/i18n/server";

export function PropertyCard({ property, startReview = false }: { property: DbProperty; startReview?: boolean }) {
  const t = getT();
  return (
    <Link
      href={`/property/${property.id}${startReview ? "?startReview=1" : ""}`}
      className="group flex flex-col rounded-xl border transition-colors hover:border-[var(--ks-border-strong)]"
      style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
    >
      <PropertyThumb tone={property.heroTone} name={property.name} src={property.photos[0]} housing={property.isHousing} className="h-36 w-full rounded-t-xl" />

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--ks-text)] group-hover:underline">{property.name}</h3>
          <RatingBadge rating={property.overallRating} />
        </div>

        <p className="text-xs" style={{ color: "var(--ks-text-muted)" }}>
          {property.parentCategoryName ? `${property.parentCategoryName} · ` : ""}
          {property.categoryName}
        </p>

        <p className="flex items-center gap-1 text-xs" style={{ color: "var(--ks-text-faint)" }}>
          <MapPin size={12} />
          {property.locality}, {property.district}
        </p>

        <div className="mt-auto flex items-center justify-between pt-2 text-xs" style={{ color: "var(--ks-text-faint)" }}>
          <span>{t.n("count.review", property.approvedReviewCount)}</span>
          {property.verifiedProofCount > 0 && <VerifiedBadge count={property.verifiedProofCount} />}
        </div>
      </div>
    </Link>
  );
}
