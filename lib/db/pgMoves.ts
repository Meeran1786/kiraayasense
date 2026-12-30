import "server-only";
import { prisma } from "@/lib/prisma";
import { isPgName, PG_SLUG, PG_SOURCE_SLUGS } from "@/lib/pgListings";

/** Listings filed as hostels, hotels or flats whose name says they are a PG. */
export interface PgCandidate {
  id: string;
  name: string;
  locality: string;
  district: string;
  category: string;
}

export const PG_MOVE_ACTION = "PG_LISTINGS_MOVED";
export const PG_UNDO_ACTION = "PG_LISTINGS_MOVE_UNDONE";

/** Audit-log metadata of one move, enough to undo it. */
export interface PgMoveLog {
  count: number;
  /** Listing ids by the category id they came from. */
  moves: Record<string, string[]>;
}

export async function pgCandidates(): Promise<PgCandidate[]> {
  const rows = await prisma.property.findMany({
    where: {
      status: { in: ["APPROVED", "PENDING_VERIFICATION"] },
      category: { slug: { in: PG_SOURCE_SLUGS } },
      // A wide net the database can apply; isPgName decides.
      OR: ["pg", "p.g", "p g", "paying"].map((s) => ({ name: { contains: s, mode: "insensitive" as const } })),
    },
    select: { id: true, name: true, district: true, locality: { select: { name: true } }, category: { select: { name: true } } },
    orderBy: [{ district: "asc" }, { name: "asc" }],
  });
  return rows
    .filter((r) => isPgName(r.name))
    .map((r) => ({ id: r.id, name: r.name, locality: r.locality.name, district: r.district, category: r.category.name }));
}

// Postgres allows 65,535 bound values in one statement.
const CHUNK = 5000;
const chunks = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, (i + 1) * CHUNK));

/** Moves every candidate except `keep` into PG, and records where each came from. */
export async function movePgs(actorUserId: string, keep: string[]): Promise<number> {
  const pg = await prisma.category.findUniqueOrThrow({ where: { slug: PG_SLUG }, select: { id: true } });
  const skip = new Set(keep);
  const ids = (await pgCandidates()).map((c) => c.id).filter((id) => !skip.has(id));
  if (!ids.length) return 0;

  return prisma.$transaction(
    async (tx) => {
      const moves: PgMoveLog["moves"] = {};
      let count = 0;
      for (const part of chunks(ids)) {
        const rows = await tx.property.findMany({
          where: { id: { in: part }, category: { slug: { in: PG_SOURCE_SLUGS } } },
          select: { id: true, categoryId: true },
        });
        for (const r of rows) (moves[r.categoryId] ??= []).push(r.id);
        count += (await tx.property.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { categoryId: pg.id } })).count;
      }
      if (count) {
        await tx.auditLog.create({
          data: { actorUserId, action: PG_MOVE_ACTION, entityType: "Category", entityId: pg.id, metadata: { count, moves } },
        });
      }
      return count;
    },
    { timeout: 60_000 }
  );
}

/** The latest move, unless it was already undone. */
export async function lastPgMove() {
  const last = await prisma.auditLog.findFirst({
    where: { action: { in: [PG_MOVE_ACTION, PG_UNDO_ACTION] } },
    orderBy: { createdAt: "desc" },
  });
  return last?.action === PG_MOVE_ACTION ? { id: last.id, at: last.createdAt, log: last.metadata as unknown as PgMoveLog, entityId: last.entityId } : null;
}

/** Puts the latest move's listings back, leaving any an admin has since moved elsewhere. */
export async function undoPgMove(actorUserId: string): Promise<number> {
  const last = await lastPgMove();
  if (!last) return 0;
  return prisma.$transaction(
    async (tx) => {
      let count = 0;
      for (const [categoryId, ids] of Object.entries(last.log.moves)) {
        for (const part of chunks(ids)) {
          count += (await tx.property.updateMany({ where: { id: { in: part }, categoryId: last.entityId }, data: { categoryId } })).count;
        }
      }
      await tx.auditLog.create({
        data: { actorUserId, action: PG_UNDO_ACTION, entityType: "Category", entityId: last.entityId, metadata: { count, undoes: last.id } },
      });
      return count;
    },
    { timeout: 60_000 }
  );
}
