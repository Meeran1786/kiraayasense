import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AREAS, type Area } from "@/lib/areaList";
import { slugify } from "@/lib/hubPaths";

/**
 * Which listings belong to a popular area (lib/areaList.ts):
 *
 * 1. A home whose own name mentions the area ("Zolo Lance, PG in HSR
 *    Layout"), if it is within a few kilometres of it.
 * 2. Any listing in a neighbourhood nearer to this area than to any other,
 *    within the area's reach, unless it is a home that names another area
 *    close by.
 *
 * Only homes are matched by name: a shop called "Karol Bagh Sweets" can be
 * anywhere. areaWhere (for queries) and areasOf (for one listing) state the
 * same rule, so keep them in step.
 */
export interface ResolvedArea {
  slug: string;
  name: string;
  slugs: string[];
  terms: string[];
  /** The locality saved under the area's own name, if there is one. */
  row: string | null;
  /** Localities that belong to the area. */
  own: string[];
  /** Localities close enough for a home's name to count. */
  wide: string[];
  /** Spellings of the areas close by. */
  rivals: string[];
  /** Other areas of the city, nearest first. */
  nearest: string[];
}

const REACH_KM = 2;
const RIVAL_KM = 4;
/** At least the longest reach plus RIVAL_KM, so a home that names a rival always lands on the rival's page. */
const NAME_KM = 8;
const TTL_MS = 10 * 60_000;

interface CityPlaces {
  slug: string;
  places: { state: string; district: string }[];
}

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.2;

const cache = new Map<string, { at: number; areas: Promise<ResolvedArea[]> }>();

export function areasOfCity(city: CityPlaces): Promise<ResolvedArea[]> {
  if (!AREAS[city.slug]) return Promise.resolve([]);
  const hit = cache.get(city.slug);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.areas;
  const areas = load(city, AREAS[city.slug]);
  cache.set(city.slug, { at: Date.now(), areas });
  // Don't keep a failed load.
  areas.catch(() => cache.delete(city.slug));
  return areas;
}

async function load(city: CityPlaces, list: Area[]): Promise<ResolvedArea[]> {
  const rows = (
    await Promise.all(
      city.places.map(
        (p) => prisma.$queryRaw<{ id: string; name: string; lat: number | null; lng: number | null }[]>`
          SELECT id::text AS id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
          FROM localities WHERE state = ${p.state} AND district = ${p.district}`
      )
    )
  ).flat();

  const areas = list.map((area) => {
    const spellings = [area.name, ...(area.also ?? [])];
    const slugs = Array.from(new Set(spellings.map(slugify)));
    const others = list.filter((o) => o !== area).sort((x, y) => km(area, x) - km(area, y));
    return {
      area,
      slug: slugs[0],
      name: area.name,
      slugs,
      terms: spellings.map((s) => s.toLowerCase()),
      row: null as string | null,
      own: [] as string[],
      wide: [] as string[],
      rivals: others.filter((o) => km(area, o) <= RIVAL_KM).flatMap((o) => [o.name, ...(o.also ?? [])].map((s) => s.toLowerCase())),
      nearest: others.map((o) => slugify(o.name)),
    };
  });

  const named = new Set<string>();
  for (const r of rows) {
    const byName = areas.find((x) => x.slugs.includes(slugify(r.name)));
    if (byName) {
      byName.row ??= r.id;
      byName.own.push(r.id);
      byName.wide.push(r.id);
      named.add(r.id);
    }
  }
  for (const r of rows) {
    if (r.lat === null || r.lng === null) continue;
    const at = { lat: r.lat, lng: r.lng };
    let best: { x: (typeof areas)[number]; d: number } | null = null;
    for (const x of areas) {
      const d = km(x.area, at);
      if (d <= NAME_KM && !x.wide.includes(r.id)) x.wide.push(r.id);
      if (d <= (x.area.km ?? REACH_KM) && (!best || d < best.d)) best = { x, d };
    }
    if (best && !named.has(r.id)) best.x.own.push(r.id);
  }
  return areas.map(({ area: _, ...x }) => x);
}

const mentions = (terms: string[]): Prisma.PropertyWhereInput[] => terms.map((t) => ({ name: { contains: t, mode: "insensitive" as const } }));

/** `homes` is true for the housing category, whose names say where they are. */
export function areaWhere(a: ResolvedArea, homes: boolean): Prisma.PropertyWhereInput {
  if (!homes) return { localityId: { in: a.own } };
  return {
    OR: [
      { localityId: { in: a.own }, ...(a.rivals.length ? { NOT: { OR: mentions(a.rivals) } } : {}) },
      { localityId: { in: a.wide }, OR: mentions(a.terms) },
    ],
  };
}

/** The areas one listing belongs to: usually one, none outside the popular areas. */
export function areasOf(areas: ResolvedArea[], p: { localityId: string; name: string }, homes: boolean): ResolvedArea[] {
  const name = p.name.toLowerCase();
  const says = (terms: string[]) => terms.some((t) => name.includes(t));
  return areas.filter(
    (a) => (a.own.includes(p.localityId) && !(homes && says(a.rivals))) || (homes && a.wide.includes(p.localityId) && says(a.terms))
  );
}
