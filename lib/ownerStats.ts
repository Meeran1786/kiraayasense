import "server-only";
import { prisma } from "@/lib/prisma";
import { istDayKey } from "@/lib/rewards";

/**
 * Counters for the Growth Kit: scans of the QR poster, taps on the review
 * link, and loads of the website badge and reviews widget. Only a daily total
 * per business is kept, nothing about who visited.
 */
export type OwnerStatKind = "QR_SCAN" | "LINK_CLICK" | "BADGE_VIEW" | "WIDGET_VIEW";

/** Link-preview fetchers, crawlers and scripts, which are not customers. */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|telegram|slack|discord|skype|curl|wget|python|node-fetch|axios|headless|monitor/i;

export function isBot(req: Request): boolean {
  const ua = req.headers.get("user-agent") ?? "";
  return !ua || BOT.test(ua) || req.headers.get("purpose") === "prefetch" || !!req.headers.get("sec-purpose")?.includes("prefetch");
}

/** True when the badge or widget is loading on our own pages (the dashboard preview). */
export function isOwnSite(req: Request): boolean {
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  const host = req.headers.get("host");
  try {
    return !!host && new URL(req.headers.get("referer") ?? "").host === host;
  } catch {
    return false;
  }
}

const dayOf = (d: Date) => new Date(`${istDayKey(d)}T00:00:00Z`);

/** Adds one to today's total. Never throws: a counter must not break the page it counts. */
export async function countOwnerStat(propertyId: string, kind: OwnerStatKind, now = new Date()): Promise<void> {
  // One atomic statement, so two visits at the same moment both count. No row
  // is added for an id that isn't a business.
  await prisma.$executeRaw`
    INSERT INTO "owner_tool_stats" ("propertyId", "day", "kind", "count")
    SELECT p."id", ${istDayKey(now)}::date, ${kind}, 1 FROM "properties" p WHERE p."id" = ${propertyId}::uuid
    ON CONFLICT ("propertyId", "day", "kind") DO UPDATE SET "count" = "owner_tool_stats"."count" + 1`.catch((e) =>
    console.error("[ownerStats]", e)
  );
}

export interface OwnerStats {
  qr: { recent: number; total: number };
  link: { recent: number; total: number };
  /** Badge and reviews widget together. */
  badge: { recent: number; total: number };
}

export const OWNER_STATS_DAYS = 30;

export async function ownerStats(propertyId: string, now = new Date()): Promise<OwnerStats> {
  const from = new Date(dayOf(now).getTime() - (OWNER_STATS_DAYS - 1) * 86400000);
  const [total, recent] = await Promise.all([
    prisma.ownerToolStat.groupBy({ by: ["kind"], where: { propertyId }, _sum: { count: true } }),
    prisma.ownerToolStat.groupBy({ by: ["kind"], where: { propertyId, day: { gte: from } }, _sum: { count: true } }),
  ]);
  const sum = (rows: typeof total, ...kinds: OwnerStatKind[]) =>
    rows.filter((r) => (kinds as string[]).includes(r.kind)).reduce((a, r) => a + (r._sum.count ?? 0), 0);
  const both = (...kinds: OwnerStatKind[]) => ({ recent: sum(recent, ...kinds), total: sum(total, ...kinds) });
  return { qr: both("QR_SCAN"), link: both("LINK_CLICK"), badge: both("BADGE_VIEW", "WIDGET_VIEW") };
}
