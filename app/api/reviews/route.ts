import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { shortReviewSchema } from "@/lib/reviewValidation";
import { onReviewSubmitted } from "@/lib/notify/events";

const VISIT_COOLDOWN_DAYS = 30;

/**
 * POST /api/reviews: the short review. Overall stars and one comment; proof
 * is optional and earns the Verified badge. Detail ratings are added after
 * with PATCH /api/reviews/:id/details, and proof later with
 * POST /api/reviews/:id/proof. Same rules as the client form
 * (lib/reviewValidation.ts).
 *
 * FR-REV-1: requires an authenticated session — this is the actual
 * enforcement point, not just the UI gate in WriteReviewGate.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Sign in before submitting a review" } },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = shortReviewSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION",
          message: parsed.error.issues[0]?.message ?? "Review submission failed validation",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 422 }
    );
  }

  const input = parsed.data;

  const property = await prisma.property.findUnique({ where: { id: input.propertyId } });
  if (!property || property.status !== "APPROVED") {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Business not found" } },
      { status: 404 }
    );
  }

  // A reviewer can add a new visit to a business they already reviewed, but
  // only 30 days after their last one (unless that was rejected). Each visit
  // is its own review; the business rating uses only their latest.
  const cooldownStart = new Date(Date.now() - VISIT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
  const recentReview = await prisma.review.findFirst({
    where: {
      propertyId: input.propertyId,
      userId: session.user.id,
      createdAt: { gte: cooldownStart },
      status: { not: "REJECTED" },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recentReview) {
    const nextAllowed = new Date(recentReview.createdAt.getTime() + VISIT_COOLDOWN_DAYS * 24 * 60 * 60 * 1000);
    return NextResponse.json(
      {
        error: {
          code: "COOLDOWN",
          message: `You reviewed this business recently. You can add a new visit from ${nextAllowed.toLocaleDateString("en-IN", { day: "numeric", month: "long" })}.`,
        },
      },
      { status: 409 }
    );
  }

  const consentedAt = new Date();

  const review = await prisma.$transaction(async (tx) => {
    const created = await tx.review.create({
      data: {
        propertyId: input.propertyId,
        userId: session.user.id,
        overallStars: input.overall,
        comment: input.comment,
        isAnonymous: input.isAnonymous,
        proofs: {
          create: input.proofStorageKeys.map((p) => ({
            proofType: p.proofType,
            storageKey: p.storageKey,
            mimeType: "application/octet-stream",
            byteSize: 0,
            consentedAt,
          })),
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: session.user.id,
        action: "REVIEW_SUBMITTED",
        entityType: "Review",
        entityId: created.id,
        metadata: { propertyId: input.propertyId },
      },
    });

    return created;
  });

  onReviewSubmitted(review.id);
  return NextResponse.json({ id: review.id, status: review.status }, { status: 201 });
}
