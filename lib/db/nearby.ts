import "server-only";
import { prisma } from "@/lib/prisma";
import { VALID_NAME_WHERE } from "@/lib/businessName";
import { listReviewedFirst, type DbProperty } from "@/lib/db/properties";

/**
 * Up to `n` listings of the same category to compare with: reviewed ones in
 * the same city first, then the nearest others.
 */
export async function nearbyListings(p: Pick<DbProperty, "id" | "categoryId" | "state" | "district">, n = 4): Promise<DbProperty[]> {
  const reviewed = await listReviewedFirst(
    { status: "APPROVED", ...VALID_NAME_WHERE, id: { not: p.id }, categoryId: p.categoryId, state: p.state, district: p.district },
    n,
    true
  );
  if (reviewed.length >= n) return reviewed;
  // A few spare, because listings without a real name are dropped afterwards.
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT p.id::text AS id FROM properties p
    WHERE p.status = 'APPROVED' AND p."categoryId" = ${p.categoryId}::uuid AND p.state = ${p.state} AND p.district = ${p.district}
      AND p.id <> ${p.id}::uuid
      AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r."propertyId" = p.id AND r.status = 'APPROVED')
    ORDER BY ST_Distance(p.location, (SELECT location FROM properties WHERE id = ${p.id}::uuid)) ASC NULLS LAST, p.name
    LIMIT ${n * 2}`;
  const order = new Map(rows.map((r, i) => [r.id, i]));
  const rest = await listReviewedFirst({ id: { in: rows.map((r) => r.id) } }, n * 2);
  return [...reviewed, ...rest.sort((a, b) => order.get(a.id)! - order.get(b.id)!)].slice(0, n);
}
