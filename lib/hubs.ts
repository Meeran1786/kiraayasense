import "server-only";
import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { staleCacheBy } from "@/lib/staleCache";
import { VALID_NAME_WHERE } from "@/lib/businessName";
import { cityForDistrict } from "@/lib/cities";
import { areasOf, areasOfCity, areaWhere, type ResolvedArea } from "@/lib/areas";
import { getCategoryTree, type CategoryNode, type SubCategory } from "@/lib/db/categories";
import { hubPath, slugify, topFromSegment, typeSegment } from "@/lib/hubPaths";

/** A city as visitors know it, which can span several districts (Mumbai and Mumbai Suburban). */
export interface HubCity {
  slug: string;
  name: string;
  state: string;
  /** Most listings first. */
  places: { state: string; district: string }[];
}

export interface HubLocality {
  slug: string;
  name: string;
  /** Rows of the localities table it covers. */
  ids: string[];
  /** The one that stands for it in a /search link or a follow; null for an area no row is named after. */
  row: string | null;
  /** Set for a popular area, which also gathers the neighbourhoods around it (lib/areas.ts). */
  area?: ResolvedArea;
}

export interface Hub {
  top: CategoryNode;
  type: SubCategory | null;
  city: HubCity | null;
  locality: HubLocality | null;
  path: string;
}

const LIVE: Prisma.PropertyWhereInput = { status: "APPROVED", ...VALID_NAME_WHERE };

// Which districts have listings changes rarely and takes a scan of every
// listing, so it is kept for ten minutes. Indexing decisions never use it.
const TTL_MS = 10 * 60_000;
let cities: { at: number; list: Promise<HubCity[]> } | null = null;

export function hubCities(): Promise<HubCity[]> {
  if (!cities || Date.now() - cities.at > TTL_MS) {
    const list = loadCities();
    cities = { at: Date.now(), list };
    // Don't keep a failed load.
    list.catch(() => (cities = null));
  }
  return cities.list;
}

async function loadCities(): Promise<HubCity[]> {
  const groups = await prisma.property.groupBy({
    by: ["state", "district"],
    where: { status: "APPROVED" },
    _count: { _all: true },
    orderBy: { _count: { id: "desc" } },
  });
  const bySlug = new Map<string, HubCity>();
  // Major cities first, so a small district never takes a major city's address.
  const major = (g: (typeof groups)[number]) => Number(!!cityForDistrict(g.district, g.state));
  for (const g of [...groups].sort((a, b) => major(b) - major(a))) {
    if (!g.district) continue;
    const known = cityForDistrict(g.district, g.state);
    let slug = known?.key ?? slugify(g.district);
    if (!slug) continue;
    // Two small districts can share a name; the smaller one gets its state added.
    const clash = bySlug.get(slug);
    if (clash && !known && clash.state !== g.state) slug = `${slug}-${slugify(g.state)}`;
    const city = bySlug.get(slug) ?? { slug, name: known?.name ?? g.district, state: known?.state ?? g.state, places: [] };
    city.places.push({ state: g.state, district: g.district });
    bySlug.set(slug, city);
  }
  return Array.from(bySlug.values());
}

/** The city a listing or an old ?city= link belongs to. The state may be missing on old links. */
export async function cityOf(district: string, state?: string): Promise<HubCity | null> {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return (await hubCities()).find((c) => c.places.some((p) => same(p.district, district) && (!state || same(p.state, state)))) ?? null;
}

export const placesWhere = (city: HubCity): Prisma.PropertyWhereInput => ({
  OR: city.places.map((p) => ({ state: p.state, district: p.district })),
});

async function localityBySlug(city: HubCity, slug: string): Promise<HubLocality | null> {
  const area = (await areasOfCity(city)).find((a) => a.slugs.includes(slug));
  if (area) return { slug: area.slug, name: area.name, ids: area.own, row: area.row, area };
  const rows = await prisma.locality.findMany({
    where: { OR: city.places.map((p) => ({ state: p.state, district: p.district })) },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const match = rows.filter((l) => slugify(l.name) === slug);
  return match.length ? { slug, name: match[0].name, ids: match.map((l) => l.id), row: match[0].id } : null;
}

/** The hub at /{top}/{rest…}, or null when there is no such page. */
export const resolveHub = cache(async (topSeg: string, restKey: string): Promise<Hub | null> => {
  const rest = restKey ? restKey.split("/") : [];
  const topSlug = topFromSegment(topSeg);
  const top = topSlug ? (await getCategoryTree()).find((c) => c.slug === topSlug) : undefined;
  if (!top || rest.length > 3) return null;

  const type = rest.length ? top.children.find((c) => typeSegment(top.slug, c.slug) === rest[0]) ?? null : null;
  const [citySlug, localitySlug, extra] = type ? rest.slice(1) : rest;
  if (extra) return null;
  const city = citySlug ? (await hubCities()).find((c) => c.slug === citySlug) ?? null : null;
  if (citySlug && !city) return null;
  const locality = city && localitySlug ? await localityBySlug(city, localitySlug) : null;
  if (localitySlug && !locality) return null;
  return { top, type, city, locality, path: hubPath({ top: top.slug, type: type?.slug, city: city?.slug, locality: locality?.slug }) };
});

const isHomes = (topSlug: string) => topSlug === "housing";

const localityWhere = (l: HubLocality, topSlug: string): Prisma.PropertyWhereInput =>
  l.area ? areaWhere(l.area, isHomes(topSlug)) : { localityId: { in: l.ids } };

/**
 * What /search?locality=… covers: the whole popular area when the locality is
 * one, so "see all" on an area page finds the same listings as the page.
 */
export async function searchLocalityWhere(localityId: string, topSlug: string | null): Promise<Prisma.PropertyWhereInput> {
  const only = { localityId };
  if (!topSlug || !/^[0-9a-f-]{36}$/i.test(localityId)) return only;
  const row = await prisma.locality.findUnique({ where: { id: localityId }, select: { name: true, state: true, district: true } });
  const city = row && (await cityOf(row.district, row.state));
  if (!row || !city) return only;
  const area = (await areasOfCity(city)).find((a) => a.slugs.includes(slugify(row.name)));
  return area ? areaWhere(area, isHomes(topSlug)) : only;
}

/** Listings on a hub. */
export function hubWhere(h: Pick<Hub, "top" | "type" | "city" | "locality">): Prisma.PropertyWhereInput {
  return {
    ...LIVE,
    categoryId: { in: h.type ? [h.type.id] : [h.top.id, ...h.top.children.map((c) => c.id)] },
    ...(h.city ? placesWhere(h.city) : {}),
    // Under AND, because a city's places are an OR of their own.
    ...(h.locality ? { AND: [localityWhere(h.locality, h.top.slug)] } : {}),
  };
}

export const hubCounts = cache(async (h: Hub): Promise<{ listings: number; reviewed: number }> => {
  const where = hubWhere(h);
  const [listings, reviewed] = await Promise.all([
    prisma.property.count({ where }),
    prisma.property.count({ where: { ...where, reviews: { some: { status: "APPROVED" } } } }),
  ]);
  return { listings, reviewed };
});

/**
 * The hub an old /search?category=…&state=…&city=…&locality=… link stands for.
 * Null when there isn't one (a state with no city, an unknown category).
 */
export async function hubForSearch(p: { category?: string; state?: string; city?: string; locality?: string }): Promise<string | null> {
  if (!p.category || (p.state && !p.city) || (p.locality && !p.city)) return null;
  const tree = await getCategoryTree();
  const top = tree.find((t) => t.slug === p.category || t.children.some((c) => c.slug === p.category));
  if (!top) return null;
  const type = top.slug === p.category ? null : p.category;
  if (!p.city) return hubPath({ top: top.slug, type });
  const city = await cityOf(p.city, p.state);
  if (!city) return null;
  let locality: string | null = null;
  if (p.locality) {
    if (!/^[0-9a-f-]{36}$/i.test(p.locality)) return null;
    const row = await prisma.locality.findUnique({ where: { id: p.locality }, select: { name: true } });
    const slug = row ? slugify(row.name) : "";
    if (!slug) return null;
    locality = (await areasOfCity(city)).find((a) => a.slugs.includes(slug))?.slug ?? slug;
  }
  return hubPath({ top: top.slug, type, city: city.slug, locality });
}

/**
 * The locality pages one listing appears on: the popular area first, then its
 * own neighbourhood when that is a page of its own.
 */
export async function localitiesFor(
  city: HubCity,
  topSlug: string,
  p: { localityId: string; localityName: string; name: string }
): Promise<{ slug: string; name: string }[]> {
  const areas = await areasOfCity(city);
  const slug = slugify(p.localityName);
  return [
    ...areasOf(areas, p, isHomes(topSlug)).map((a) => ({ slug: a.slug, name: a.name })),
    ...(slug && !areas.some((a) => a.slugs.includes(slug)) ? [{ slug, name: p.localityName }] : []),
  ];
}

/** The localities whose followers hear about a listing: its own, and the popular area it is in. */
export async function followedLocalityIds(p: { localityId: string; name: string; state: string; district: string }, topSlug: string): Promise<string[]> {
  const city = await cityOf(p.district, p.state);
  const areas = city ? areasOf(await areasOfCity(city), p, isHomes(topSlug)) : [];
  return Array.from(new Set([p.localityId, ...areas.flatMap((a) => (a.row ? [a.row] : []))]));
}

/** Every hub one listing appears on, from the widest to the narrowest. */
export async function hubPathsForProperty(propertyId: string): Promise<string[]> {
  const p = await prisma.property.findUnique({
    where: { id: propertyId },
    select: { name: true, localityId: true, state: true, district: true, locality: { select: { name: true } }, category: { select: { slug: true, parent: { select: { slug: true } } } } },
  });
  if (!p) return [];
  const city = await cityOf(p.district, p.state);
  const top = p.category.parent?.slug ?? p.category.slug;
  const localities = city ? await localitiesFor(city, top, { ...p, localityName: p.locality.name }) : [];
  return hubPathsFor(top, p.category.parent ? p.category.slug : null, city?.slug, localities.map((l) => l.slug));
}

export function hubPathsFor(top: string, type: string | null, city: string | undefined, localities: string[]): string[] {
  return (type ? [null, type] : [null]).flatMap((t) => [
    hubPath({ top, type: t }),
    ...(city ? [hubPath({ top, type: t, city }), ...localities.map((locality) => hubPath({ top, type: t, city, locality }))] : []),
  ]);
}

export interface HubLink {
  /** Category slug, on links to other types. */
  slug?: string;
  label: string;
  path: string;
  count: number;
}

/** Listings per district in some categories (ids joined by commas), up to ten minutes old: it only feeds links. */
const countsByDistrict = staleCacheBy(TTL_MS, (categoryIds) =>
  prisma.property.groupBy({
    by: ["state", "district"],
    where: { ...LIVE, categoryId: { in: categoryIds.split(",") } },
    _count: { _all: true },
  })
);

/** Links from a hub to its neighbours, so visitors and crawlers can move between them. */
export async function hubLinks(h: Hub): Promise<{ types: (HubLink & { slug: string })[]; cities: HubLink[]; localities: HubLink[] }> {
  const base = { top: h.top.slug, type: h.type?.slug };
  const [byType, byDistrict, byLocality] = await Promise.all([
    // Other types in the same place.
    prisma.property.groupBy({ by: ["categoryId"], where: hubWhere({ ...h, type: null }), _count: { _all: true } }),
    // The same category in other cities.
    h.locality ? [] : countsByDistrict(h.type ? h.type.id : [h.top.id, ...h.top.children.map((c) => c.id)].join(",")),
    h.city ? prisma.property.groupBy({ by: ["localityId"], where: hubWhere({ ...h, locality: null }), _count: { _all: true } }) : [],
  ]);

  const types = h.top.children
    .map((c) => ({
      label: c.name,
      slug: c.slug,
      path: hubPath({ top: h.top.slug, type: c.slug, city: h.city?.slug, locality: h.locality?.slug }),
      count: byType.find((g) => g.categoryId === c.id)?._count._all ?? 0,
    }))
    .filter((c) => c.count > 0 && c.slug !== h.type?.slug);

  const all = await hubCities();
  const cityCounts = new Map<string, HubLink>();
  for (const g of byDistrict) {
    const city = all.find((c) => c.places.some((p) => p.state === g.state && p.district === g.district));
    if (!city || city.slug === h.city?.slug) continue;
    const link = cityCounts.get(city.slug) ?? { label: city.name, path: hubPath({ ...base, city: city.slug }), count: 0 };
    link.count += g._count._all;
    cityCounts.set(city.slug, link);
  }

  return {
    types,
    cities: Array.from(cityCounts.values()).sort((a, b) => b.count - a.count).slice(0, 12),
    localities: h.city ? await localityLinks(h, h.city, byLocality) : [],
  };
}

const LOCALITY_LINKS = 24;
const NEARBY_LINKS = 8;

/** The biggest areas and localities on a city page; the nearest ones on a locality page. */
async function localityLinks(h: Hub, city: HubCity, groups: { localityId: string; _count: { _all: number } }[]): Promise<HubLink[]> {
  const counts = new Map(groups.map((g) => [g.localityId, g._count._all]));
  const ids = Array.from(counts.keys());
  if (!ids.length) return [];
  const path = (locality: string) => hubPath({ top: h.top.slug, type: h.type?.slug, city: city.slug, locality });
  const areas = await areasOfCity(city);
  const here = h.locality;
  const area = here?.area;
  // The popular areas that have listings: the nearest ones to an area, or the
  // one around a neighbourhood.
  const around = area
    ? area.nearest.slice(0, NEARBY_LINKS).flatMap((slug) => areas.filter((a) => a.slug === slug))
    : here
      ? areas.filter((a) => here.ids.some((id) => a.own.includes(id)))
      : areas;
  const areaLinks = (await areaCounts(h, around, counts)).filter((l) => l.count > 0);
  if (area) return areaLinks;

  const rows = here
    ? await prisma.$queryRaw<{ id: string; name: string }[]>`
        SELECT l.id::text AS id, l.name FROM localities l
        LEFT JOIN (SELECT location FROM localities WHERE id = ANY(${here.ids}::uuid[]) AND location IS NOT NULL LIMIT 1) here ON true
        WHERE l.id = ANY(${ids}::uuid[])
        ORDER BY ST_Distance(l.location, here.location) ASC NULLS LAST, l.name`
    : await prisma.locality.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });

  const links = new Map<string, HubLink>();
  for (const r of rows) {
    const slug = slugify(r.name);
    if (!slug || slug === here?.slug || areas.some((a) => a.slugs.includes(slug))) continue;
    const link = links.get(slug) ?? { label: r.name, path: path(slug), count: 0 };
    link.count += counts.get(r.id) ?? 0;
    links.set(slug, link);
  }
  const list = Array.from(links.values());
  const biggest = (x: HubLink, y: HubLink) => y.count - x.count || x.label.localeCompare(y.label);
  return here ? [...areaLinks, ...list].slice(0, NEARBY_LINKS) : [...areaLinks.sort(biggest), ...list.sort(biggest)].slice(0, LOCALITY_LINKS);
}

/** How many of a hub's listings are in each area. */
async function areaCounts(h: Hub, areas: ResolvedArea[], byLocality: Map<string, number>): Promise<HubLink[]> {
  if (!areas.length) return [];
  const n = new Map<string, number>();
  if (isHomes(h.top.slug)) {
    // Homes are matched by name too, so each one has to be looked at.
    const rows = await prisma.property.findMany({ where: hubWhere({ ...h, locality: null }), select: { localityId: true, name: true } });
    for (const r of rows) for (const a of areasOf(areas, r, true)) n.set(a.slug, (n.get(a.slug) ?? 0) + 1);
  } else {
    for (const a of areas) n.set(a.slug, a.own.reduce((sum, id) => sum + (byLocality.get(id) ?? 0), 0));
  }
  return areas.map((a) => ({
    label: a.name,
    path: hubPath({ top: h.top.slug, type: h.type?.slug, city: h.city?.slug, locality: a.slug }),
    count: n.get(a.slug) ?? 0,
  }));
}
