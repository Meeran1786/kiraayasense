import Link from "next/link";
import {
  Building2,
  Car,
  Plane,
  Laptop,
  GraduationCap,
  HeartPulse,
  Landmark,
  Wifi,
  ShoppingBag,
  UtensilsCrossed,
  Bus,
  Wrench,
  Home,
  ScrollText,
  Store,
  type LucideIcon,
} from "lucide-react";
import { ArrowRight, Sparkles } from "lucide-react";
import { getCategoryTree } from "@/lib/db/categories";
import { getT } from "@/lib/i18n/server";
import { categoryName } from "@/lib/i18n/translate";

// Icons for the seeded top-level categories; categories admins add later
// fall back to a generic storefront.
const ICONS: Record<string, LucideIcon> = {
  housing: Building2,
  automotive: Car,
  aerospace: Plane,
  "it-ites": Laptop,
  education: GraduationCap,
  healthcare: HeartPulse,
  "banking-finance": Landmark,
  telecom: Wifi,
  "ecommerce-retail": ShoppingBag,
  "food-hospitality": UtensilsCrossed,
  "travel-transport": Bus,
  "home-services": Wrench,
  "real-estate": Home,
  "government-utilities": ScrollText,
};

/** Launch cities for the flagship card's quick links (see lib/seoIndex.ts). */
const FLAGSHIP_CITIES = [
  { name: "Hyderabad", state: "Telangana", district: "Hyderabad" },
  { name: "Delhi", state: "Delhi", district: "New Delhi" },
  { name: "Mumbai", state: "Maharashtra", district: "Mumbai" },
  { name: "Bengaluru", state: "Karnataka", district: "Bengaluru Urban" },
];
const FLAGSHIP_SUBS = ["housing-pg", "housing-flat", "housing-hostel", "housing-co-living"];

/**
 * Category grid with Housing & stays as the flagship (the brand is
 * Kiraaya, "rent"): a wide highlighted card with quick links to PGs,
 * rentals and hostels and to PGs in the launch cities, then every other
 * category as before.
 */
export async function CategoryChips() {
  const categories = await getCategoryTree();
  const t = getT();
  const housing = categories.find((c) => c.slug === "housing");
  const others = categories.filter((c) => c.slug !== "housing");
  const subs = housing ? FLAGSHIP_SUBS.map((slug) => housing.children.find((c) => c.slug === slug)).filter((c): c is NonNullable<typeof c> => !!c) : [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <h2 className="mb-4 text-sm font-semibold text-[var(--ks-text)]">{t("home.browse")}</h2>
      {housing && (
        <div
          className="mb-3 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between"
          style={{
            borderColor: "color-mix(in oklch, var(--ks-coral) 45%, transparent)",
            background: "linear-gradient(120deg, color-mix(in oklch, var(--ks-coral) 12%, var(--ks-bg-elevated)), var(--ks-bg-elevated) 70%)",
          }}
        >
          <Link href="/search?category=housing" className="group flex items-start gap-3">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "color-mix(in oklch, var(--ks-coral) 18%, transparent)", color: "var(--ks-coral)" }}
            >
              <Building2 size={24} />
            </span>
            <span>
              <span className="mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide" style={{ background: "color-mix(in oklch, var(--ks-coral) 16%, transparent)", color: "var(--ks-coral)" }}>
                <Sparkles size={11} /> {t("home.flagshipBadge")}
              </span>
              <span className="flex items-center gap-1 text-base font-bold text-[var(--ks-text)] group-hover:underline">
                {categoryName(t, housing.slug, housing.name)} <ArrowRight size={15} />
              </span>
              <span className="mt-0.5 block max-w-md text-xs leading-relaxed text-[var(--ks-text-muted)]">{t("home.flagshipBody")}</span>
            </span>
          </Link>
          <div className="flex flex-col gap-2 sm:items-end">
            <div className="flex flex-wrap gap-1.5">
              {subs.map((c) => (
                <Link
                  key={c.slug}
                  href={`/search?category=${c.slug}`}
                  className="rounded-full border px-3 py-1 text-xs font-semibold text-[var(--ks-text)] hover:border-[var(--ks-coral)]"
                  style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)" }}
                >
                  {categoryName(t, c.slug, c.name)}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold">
              {FLAGSHIP_CITIES.map((c) => (
                <Link
                  key={c.name}
                  href={`/search?category=housing-pg&state=${encodeURIComponent(c.state)}&city=${encodeURIComponent(c.district)}`}
                  className="hover:underline"
                  style={{ color: "var(--ks-coral)" }}
                >
                  {t("home.flagshipCity", { city: c.name })}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
        {others.map((c) => {
          const Icon = ICONS[c.slug] ?? Store;
          return (
            <Link
              key={c.slug}
              href={`/search?category=${c.slug}`}
              className="flex flex-col items-center gap-2 rounded-xl border px-3 py-4 text-center transition-colors hover:border-[var(--ks-border-strong)]"
              style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
            >
              <Icon size={20} className="text-[var(--ks-text-muted)]" />
              <span className="text-[11px] font-medium leading-tight text-[var(--ks-text-muted)]">{categoryName(t, c.slug, c.name)}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
