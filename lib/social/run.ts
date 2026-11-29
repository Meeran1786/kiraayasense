import "server-only";
import { prisma } from "@/lib/prisma";
import { ADMIN_ROLES } from "@/lib/roles";
import { configuredNetworks, postEverywhere, type PostResult } from "./networks";
import { imageFor, pickToday, type Content } from "./content";

const ACTION = "SOCIAL_POSTED";

/**
 * The daily 6 PM IST post (deploy/social-post.sh → POST /api/cron/social-post).
 * Posts once a day to every network with keys in .env, and records each
 * posted review in the audit log so it is never posted twice.
 * dryRun returns what would be posted without posting.
 */
export async function runSocialPost({ dryRun = false, now = new Date() } = {}): Promise<{
  networks: string[];
  content: Content | null;
  results: PostResult[];
  skipped?: string;
}> {
  const networks = configuredNetworks();
  const posted = await prisma.auditLog.findMany({ where: { action: ACTION, entityType: "Review" }, select: { entityId: true } });
  const content = await pickToday(now, new Set(posted.map((p) => p.entityId)));
  if (!content) return { networks, content, results: [], skipped: "nothing to post" };
  if (dryRun) return { networks, content, results: [] };
  if (!networks.length) return { networks, content, results: [], skipped: "no social accounts set up in .env" };

  // One post a day, even if the job runs twice.
  const since = new Date(now.getTime() - 20 * 3600_000);
  const today = await prisma.auditLog.count({ where: { action: ACTION, createdAt: { gte: since } } });
  if (today) return { networks, content, results: [], skipped: "already posted today" };

  const results = await postEverywhere({ text: content.text, url: content.url, imageUrl: imageFor(content.ref) });
  const actor = await prisma.user.findFirst({
    where: { role: { in: [...ADMIN_ROLES] }, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (actor && results.some((r) => r.ok)) {
    await prisma.auditLog.create({
      data: {
        actorUserId: actor.id,
        action: ACTION,
        entityType: content.ref.kind === "review" ? "Review" : "SocialPost",
        // entityId is a UUID column; non-review posts reuse the actor's id.
        entityId: content.ref.kind === "review" ? content.ref.id : actor.id,
        metadata: { ref: content.ref, url: content.url, results } as object,
      },
    });
  }
  return { networks, content, results };
}
