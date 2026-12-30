import "server-only";
import { prisma } from "@/lib/prisma";
import { staleCache } from "@/lib/staleCache";

export interface LocationOption {
  value: string;
  label: string;
  count: number;
}

export interface LocationOptions {
  states: LocationOption[];
  cities: LocationOption[];
  localities: LocationOption[];
}

/**
 * Live listings per state and city. Counting every listing takes seconds on
 * the server, so the numbers can be up to ten minutes old.
 */
export const placeCounts = staleCache(10 * 60 * 1000, async () => {
  const rows = await prisma.property.groupBy({ by: ["state", "district"], where: { status: "APPROVED" }, _count: { _all: true } });
  return rows.map((r) => ({ state: r.state, district: r.district, count: r._count._all }));
});

/**
 * Choices for the State → City → Locality filter, each with how many live
 * listings it has. Cities are the listing's district; localities are only
 * loaded once a city is picked.
 */
export async function locationOptions(state?: string, city?: string): Promise<LocationOptions> {
  const [places, localityCounts] = await Promise.all([
    placeCounts(),
    state && city
      ? prisma.property.groupBy({ by: ["localityId"], where: { status: "APPROVED", state, district: city }, _count: { _all: true } })
      : Promise.resolve([]),
  ]);
  const byState = new Map<string, number>();
  for (const p of places) byState.set(p.state, (byState.get(p.state) ?? 0) + p.count);
  const option = (name: string, count: number): LocationOption => ({ value: name, label: name, count });
  const byName = (a: LocationOption, b: LocationOption) => a.label.localeCompare(b.label);

  const names = localityCounts.length
    ? new Map(
        (
          await prisma.locality.findMany({
            where: { id: { in: localityCounts.map((l) => l.localityId) } },
            select: { id: true, name: true },
          })
        ).map((l) => [l.id, l.name])
      )
    : new Map<string, string>();

  return {
    states: Array.from(byState, ([name, count]) => option(name, count)).filter((s) => s.value).sort(byName),
    cities: state ? places.filter((p) => p.state === state && p.district).map((p) => option(p.district, p.count)).sort(byName) : [],
    localities: localityCounts
      .filter((l) => names.has(l.localityId))
      .map((l) => ({ value: l.localityId, label: names.get(l.localityId)!, count: l._count._all }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

/** Ids of live listings within `km` of a point, nearest first (PostGIS). */
export async function nearbyPropertyIds(lat: number, lng: number, km: number, limit = 2000): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT id::text AS id FROM properties
    WHERE status = 'APPROVED' AND location IS NOT NULL
      AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${km * 1000})
    ORDER BY location <-> ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
    LIMIT ${limit}`;
  return rows.map((r) => r.id);
}
