import Link from "next/link";
import { Building } from "lucide-react";
import { getPopularCities } from "@/lib/db/properties";
import { getT } from "@/lib/i18n/server";

/**
 * Major cities only (lib/cities.ts), never localities or sectors, so the home
 * page never puts "Nithari" next to "Mumbai". Each opens the city's search page.
 */
export async function PopularCities() {
  const cities = await getPopularCities(12);
  if (cities.length === 0) return null;
  const t = getT();

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h2 className="mb-4 text-sm font-semibold text-[var(--ks-text)]">{t("home.cities")}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cities.map((c) => (
          <Link
            key={c.key}
            href={`/search?state=${encodeURIComponent(c.state)}&city=${encodeURIComponent(c.district)}`}
            className="flex items-center gap-2 rounded-xl border px-3 py-3 transition-colors hover:border-[var(--ks-border-strong)]"
            style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
          >
            <Building size={15} className="shrink-0 text-[var(--ks-text-muted)]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--ks-text)]">{c.name}</p>
              <p className="text-[11px] text-[var(--ks-text-faint)]">{t.n("count.business", c.propertyCount)}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
