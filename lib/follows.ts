import "server-only";
import { prisma } from "@/lib/prisma";
import { cityForDistrict } from "@/lib/cities";
import { VALID_NAME_WHERE } from "@/lib/businessName";

/**
 * "Follow this business / locality / city": who gets told about new verified
 * reviews and rent changes. Business followers are alerted at once
 * (lib/notify/events.ts); city and locality followers get one summary in the
 * 9 AM run (lib/notify/daily.ts).
 */

/** Enough for anyone real; stops a script from filling the table. */
export const MAX_FOLLOWS = 200;
export const MAX_SAVED_COMPARISONS = 50;

export const followKey = {
  business: (propertyId: string) => `BUSINESS:${propertyId}`,
  locality: (localityId: string) => `LOCALITY:${localityId}`,
  /** A major city is one thing to follow even when it spans several districts. */
  city: (district: string, state: string) =>
    `CITY:${cityForDistrict(district, state)?.key ?? `${district.trim().toLowerCase()}|${state.trim().toLowerCase()}`}`,
};

export type FollowTarget =
  | { kind: "BUSINESS"; propertyId: string }
  | { kind: "LOCALITY"; localityId: string }
  | { kind: "CITY"; district: string; state?: string };

/** Looks the target up in the database, so labels and links never come from the browser. */
export async function resolveTarget(t: FollowTarget) {
  const query = (params: Record<string, string>) =>
    `/search?${Object.entries(params)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join("&")}`;
  if (t.kind === "BUSINESS") {
    const p = await prisma.property.findFirst({
      where: { id: t.propertyId, status: "APPROVED", ...VALID_NAME_WHERE },
      select: { id: true, name: true },
    });
    return p && { kind: t.kind, key: followKey.business(p.id), label: p.name, path: `/property/${p.id}`, propertyId: p.id };
  }
  if (t.kind === "LOCALITY") {
    const l = await prisma.locality.findUnique({ where: { id: t.localityId }, select: { id: true, name: true, district: true, state: true } });
    return (
      l && { kind: t.kind, key: followKey.locality(l.id), label: l.name, path: query({ state: l.state, city: l.district, locality: l.id }), propertyId: null }
    );
  }
  const p = await prisma.property.findFirst({
    where: { district: t.district, ...(t.state ? { state: t.state } : {}), status: "APPROVED" },
    select: { district: true, state: true },
  });
  return (
    p && {
      kind: t.kind,
      key: followKey.city(p.district, p.state),
      label: cityForDistrict(p.district, p.state)?.name ?? p.district,
      path: query({ state: p.state, city: p.district }),
      propertyId: null,
    }
  );
}

export async function isFollowing(userId: string | undefined, key: string): Promise<boolean> {
  if (!userId) return false;
  return (await prisma.follow.count({ where: { userId, key } })) > 0;
}
