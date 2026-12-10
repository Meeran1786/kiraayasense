import "server-only";
import { prisma } from "@/lib/prisma";
import { istDayKey, POINTS, PROOF_UPGRADE_POINTS } from "@/lib/rewards";
import { channelPrefs } from "./types";
import { pushConfigured, sendPush } from "./push";

/**
 * The 7 PM IST run (deploy/daily-reminder.sh → POST /api/cron/daily-reminder):
 * a push to everyone with notifications on who hasn't opened the app today,
 * so they don't miss their daily point. Push only (no email, WhatsApp or bell
 * entry), and each person can switch it off in Profile → Alerts.
 */
export async function runDailyPointReminder(now = new Date()) {
  if (!pushConfigured()) return { reminded: 0, skipped: "push not configured" };
  const day = istDayKey(now);
  const users = await prisma.user.findMany({
    where: { status: "ACTIVE", pushSubscriptions: { some: {} } },
    select: { id: true, notificationPrefs: true },
  });
  let reminded = 0;
  for (const u of users) {
    if (!channelPrefs(u.notificationPrefs, "DAILY_POINT_REMINDER").push) continue;
    const got = await prisma.pointEvent.findUnique({ where: { dedupeKey: `DAILY_OPEN:${u.id}:${day}` }, select: { id: true } });
    if (got) continue;
    const sent = await sendPush(u.id, {
      title: "You're missing out on your point today",
      body: `Open KiraayaSense before midnight to collect today's ${POINTS.DAILY_OPEN} point.`,
      link: "/profile/rewards",
      tag: "DAILY_POINT_REMINDER",
    });
    if (sent) reminded++;
  }
  const proofNudges = await runProofNudges(now);
  return { reminded, proofNudges };
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Part of the same 7 PM run: one push, about a day after posting, to anyone
 * whose review has no proof yet, asking them to add a bill or payment
 * screenshot so it becomes Verified. Sent at most once per review
 * (reviews.proofNudgedAt), and only for reviews 20 hours to 7 days old.
 */
export async function runProofNudges(now = new Date()) {
  if (!pushConfigured()) return 0;
  const reviews = await prisma.review.findMany({
    where: {
      status: { in: ["PENDING_REVIEW", "APPROVED"] },
      proofNudgedAt: null,
      createdAt: { lte: new Date(now.getTime() - 20 * HOUR_MS), gte: new Date(now.getTime() - 7 * 24 * HOUR_MS) },
      proofs: { none: { status: { in: ["PENDING", "APPROVED"] } } },
      user: { status: "ACTIVE", pushSubscriptions: { some: {} } },
    },
    select: { id: true, status: true, userId: true, user: { select: { notificationPrefs: true } }, property: { select: { name: true } } },
    take: 500,
  });
  let sent = 0;
  for (const r of reviews) {
    await prisma.review.update({ where: { id: r.id }, data: { proofNudgedAt: now } });
    if (!channelPrefs(r.user.notificationPrefs, "ADD_PROOF_REMINDER").push) continue;
    const ok = await sendPush(r.userId, {
      title: r.status === "APPROVED" ? `Get ${PROOF_UPGRADE_POINTS} more points for your review` : "Make your review Verified",
      body: `Add a bill or payment screenshot for ${r.property.name} and your review gets the Verified badge (${POINTS.VERIFIED_REVIEW} points instead of ${POINTS.UNVERIFIED_REVIEW}).`,
      link: `/profile#add-proof-${r.id}`,
      tag: `ADD_PROOF_${r.id}`,
    });
    if (ok) sent++;
  }
  return sent;
}
