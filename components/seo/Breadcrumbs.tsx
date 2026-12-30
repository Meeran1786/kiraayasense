import Link from "next/link";
import { JsonLd } from "@/components/seo/JsonLd";
import { SITE_URL } from "@/lib/site";
import { getT } from "@/lib/i18n/server";

export interface Crumb {
  /** Shown to the visitor, in their language. */
  label: string;
  /** English name for the structured data, when `label` is translated. */
  name?: string;
  path: string;
}

/** "Home > Housing & stays > Hyderabad > …" with its BreadcrumbList. The last crumb is the current page. */
export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  const t = getT();
  const all: Crumb[] = [{ label: t("crumb.home"), name: "Home", path: "/" }, ...crumbs];
  return (
    <nav aria-label={t("crumb.label")} className="text-xs text-[var(--ks-text-faint)]">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name ?? c.label, item: `${SITE_URL}${c.path}` })),
        }}
      />
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {all.map((c, i) => (
          <li key={c.path} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden>›</span>}
            {i === all.length - 1 ? (
              <span aria-current="page" className="text-[var(--ks-text-muted)]">{c.label}</span>
            ) : (
              <Link href={c.path} className="hover:text-[var(--ks-text)] hover:underline">{c.label}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
