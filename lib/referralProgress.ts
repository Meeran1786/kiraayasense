import "server-only";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { inviteUrl, type ReferralProgress } from "@/lib/referral";
import { HOLD_DAYS, POINTS, REFERRAL_GOAL, countReferralReviews, newReferralCode } from "@/lib/rewards";

/** Everything the "share & earn" panel shows: the personal link, progress and what each step pays. */
export async function referralProgress(userId: string): Promise<ReferralProgress | null> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
  if (!me) return null;
  let code = me.referralCode;
  if (!code) {
    // Accounts from before invite links get a code here instead of at their next sign-in.
    await prisma.user.updateMany({ where: { id: userId, referralCode: null }, data: { referralCode: newReferralCode() } });
    code = (await prisma.user.findUnique({ where: { id: userId }, select: { referralCode: true } }))!.referralCode!;
  }
  const [joined, reviewed] = await Promise.all([prisma.user.count({ where: { referredById: userId } }), countReferralReviews(userId)]);
  return {
    url: inviteUrl(SITE_URL, code),
    joined,
    reviewed,
    goal: REFERRAL_GOAL,
    holdDays: HOLD_DAYS,
    points: { each: POINTS.REFERRAL_REVIEW, milestone: POINTS.REFERRAL_MILESTONE, join: POINTS.REFERRAL, welcome: POINTS.SIGNUP },
  };
}
