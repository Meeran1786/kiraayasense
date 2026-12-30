import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { awardApprovedReview, awardReferralReview } from "@/lib/rewards";
import { onProofDecided, onReferralReview } from "@/lib/notify/events";

const schema = z.object({ approvedProofIds: z.array(z.string().uuid()).default([]) });

/**
 * POST /api/admin/reviews/:id/proofs: decide proof a reviewer added to their
 * published review. Ticked proofs are approved (the review becomes Verified
 * and its 3 points become 10); the other pending ones are rejected.
 * Admin-only via middleware.ts, like the other /api/admin routes.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION", message: "Invalid request" } }, { status: 422 });

  const review = await prisma.review.findUnique({ where: { id: params.id }, include: { proofs: { where: { status: "PENDING" } } } });
  if (!review) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Review not found" } }, { status: 404 });
  if (review.status !== "APPROVED" || review.proofs.length === 0) {
    return NextResponse.json({ error: { code: "CONFLICT", message: "Nothing to check on this review" } }, { status: 409 });
  }

  const approved = new Set(parsed.data.approvedProofIds);
  const anyApproved = review.proofs.some((p) => approved.has(p.id));
  const referral = await prisma.$transaction(async (tx) => {
    for (const proof of review.proofs) {
      await tx.verificationProof.update({ where: { id: proof.id }, data: { status: approved.has(proof.id) ? "APPROVED" : "REJECTED" } });
    }
    if (anyApproved) await awardApprovedReview(tx, review.id);
    const bonus = anyApproved ? await awardReferralReview(tx, review.id) : null;
    await tx.auditLog.create({
      data: {
        actorUserId: session!.user.id,
        action: anyApproved ? "REVIEW_PROOF_APPROVED" : "REVIEW_PROOF_REJECTED",
        entityType: "Review",
        entityId: review.id,
        metadata: parsed.data,
      },
    });
    return bonus;
  });
  onProofDecided(review.id, anyApproved);
  if (referral) onReferralReview(referral);
  return NextResponse.json({ ok: true });
}
