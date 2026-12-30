import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkDetails, reviewDetailsSchema } from "@/lib/reviewValidation";
import { relationshipsForCategory } from "@/lib/db/categories";
import { resolveQuestionSet } from "@/lib/db/questionSets";

const err = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/**
 * PATCH /api/reviews/:id/details: the optional second step of a short
 * review. Up to four star taps from the business's question set, the monthly
 * rent for homes, a "does
 * well" and a "to fix" line, photos, and how the reviewer knows the business.
 * Only the reviewer, only once, and only while the review is still waiting
 * for moderation, so the new text is checked with it. Earns REVIEW_DETAILS
 * points when the review is approved (lib/rewards.ts).
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return err(401, "UNAUTHENTICATED", "Sign in first");
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return err(404, "NOT_FOUND", "Review not found");

  const parsed = reviewDetailsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(422, "VALIDATION", parsed.error.issues[0]?.message ?? "Check the details and try again");
  const input = parsed.data;

  const review = await prisma.review.findUnique({ where: { id: params.id }, include: { property: true } });
  if (!review || review.userId !== session.user.id) return err(404, "NOT_FOUND", "Review not found");
  if (review.detailsAddedAt) return err(409, "ALREADY_ADDED", "You already added details to this review");
  if (review.status !== "PENDING_REVIEW") {
    return err(409, "ALREADY_MODERATED", "This review was already checked, so details can't be added any more");
  }

  const allowed = await relationshipsForCategory(review.property.categoryId);
  if (input.relationship && !allowed.includes(input.relationship)) {
    return err(422, "VALIDATION", "That relationship isn't offered for this business");
  }
  // Questions come from the set for the picked relationship, else the
  // category's first (most common) one.
  const relationshipForSet = input.relationship ?? allowed[0];
  const set = relationshipForSet ? await resolveQuestionSet(review.property.categoryId, relationshipForSet) : null;
  if (!set || set.id !== input.questionSetId) {
    return err(409, "STALE_QUESTIONS", "These questions were just updated. Reload the page and try again.");
  }
  const problems = checkDetails(input, set);
  if (problems.length > 0) return err(422, "VALIDATION", problems[0]);

  const byId = new Map(set.questions.map((q) => [q.id, q]));
  await prisma.$transaction(async (tx) => {
    await tx.review.update({
      where: { id: review.id },
      data: {
        relationship: input.relationship,
        questionSetId: set.id,
        detailsAddedAt: new Date(),
        answers: {
          create: input.answers.map((a) => {
            const q = byId.get(a.questionId)!;
            return { questionId: q.id, questionKey: q.key, ...(q.type === "NUMBER" ? { numberValue: a.value as number } : { starValue: a.value as number }) };
          }),
        },
        reasons: {
          create: [
            ...(input.good ? [{ type: "PRO" as const, text: input.good }] : []),
            ...(input.fix ? [{ type: "CON" as const, text: input.fix }] : []),
          ],
        },
        media: {
          create: input.mediaStorageKeys.map((key) => ({
            kind: key.toLowerCase().endsWith(".mp4") ? ("VIDEO" as const) : ("PHOTO" as const),
            storageKey: key,
            mimeType: key.toLowerCase().endsWith(".mp4") ? "video/mp4" : "image/jpeg",
            byteSize: 0,
          })),
        },
      },
    });
    await tx.auditLog.create({
      data: { actorUserId: session.user.id, action: "REVIEW_DETAILS_ADDED", entityType: "Review", entityId: review.id },
    });
  });
  return NextResponse.json({ ok: true });
}
