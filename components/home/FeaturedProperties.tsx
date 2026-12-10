import Link from "next/link";
import { getFeaturedProperties } from "@/lib/db/properties";
import { PropertyCard } from "@/components/property/PropertyCard";
import { brand } from "@/lib/brand";
import { getT } from "@/lib/i18n/server";

export async function FeaturedProperties() {
  // Only listings with a real name, 1+ verified reviewer and a 4.0+ score
  // (lib/db/properties.ts). Nothing qualifying yet: no section at all.
  const properties = await getFeaturedProperties(6);
  if (properties.length === 0) return null;
  const t = getT();

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-4 flex items-end justify-between">
        <h2 className="text-sm font-semibold text-[var(--ks-text)]">{t("home.topRated")}</h2>
        <Link href="/search?verified=1&minRating=4" className="text-xs font-semibold" style={{ color: brand.coral }}>
          {t("home.viewAll")}
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((p) => (
          <PropertyCard key={p.id} property={p} />
        ))}
      </div>
    </section>
  );
}
