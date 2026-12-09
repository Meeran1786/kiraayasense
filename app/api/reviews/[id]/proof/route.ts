import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { addProofSchema, MAX_PROOFS } from "@/lib/reviewValidation";
import { onProofAdded } from "@/lib/notify/events";

const err = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/**
 * POST /api/reviews/:id/proof: the reviewer adds a bill, receipt or payment
 * screenshot to their own review, before or after it's published. A
 * moderator checks it (Admin → Reviews); once approved the review shows the
 * Verified badge, counts fully in the score, and its 3 points become 10.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return err(401, "UNAUTHENTICATED", "Sign in first");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return err(404, "NOT_FOUND", "Review not found");

  const parsed = addProofSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(422, "VALIDATION", parsed.error.issues[0]?.message ?? "Add a proof first");

  const review = await prisma.review.findUnique({ where: { id: params.id }, include: { proofs: { select: { status: true } } } });
  if (!review || review.userId !== session.user.id) return err(404, "NOT_FOUND", "Review not found");
  if (review.status !== "PENDING_REVIEW" && review.status !== "APPROVED") {
    return err(409, "NOT_OPEN", "Proof can't be added to this review");
  }
  if (review.proofs.some((p) => p.status === "APPROVED")) return err(409, "ALREADY_VERIFIED", "This review is already verified");
  if (review.proofs.filter((p) => p.status === "PENDING").length + parsed.data.proofStorageKeys.length > MAX_PROOFS) {
    return err(422, "TOO_MANY", `At most ${MAX_PROOFS} proofs can wait for a check at once`);
  }

  const consentedAt = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.verificationProof.createMany({
      data: parsed.data.proofStorageKeys.map((p) => ({
        reviewId: review.id,
        proofType: p.proofType,
        storageKey: p.storageKey,
        mimeType: "application/octet-stream",
        byteSize: 0,
        consentedAt,
      })),
    });
    await tx.auditLog.create({
      data: { actorUserId: session.user.id, action: "REVIEW_PROOF_ADDED", entityType: "Review", entityId: review.id },
    });
  });
  // A published review's proof goes to its own admin queue; a pending one is
  // checked along with the review.
  if (review.status === "APPROVED") onProofAdded(review.id);
  return NextResponse.json({ ok: true }, { status: 201 });
}
