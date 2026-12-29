import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/adminAuth";
import { prisma } from "@/lib/prisma";

/**
 * PATCH /api/admin/people/<userId> { status, reason } — suspend, ban or
 * restore an account. Super admins only. lib/auth.ts does the blocking: it
 * refuses sign-in and ends any open session as soon as the status changes.
 * Reviews already published stay up; they are moderated on their own.
 */
const schema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED", "BANNED"]),
    reason: z.string().trim().max(500).default(""),
  })
  .refine((v) => v.status === "ACTIVE" || v.reason.length >= 10, { message: "Give a reason of at least 10 characters" });

const ACTION = { ACTIVE: "USER_RESTORED", SUSPENDED: "USER_SUSPENDED", BANNED: "USER_BANNED" } as const;
const err = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireSuperAdmin();
  if ("response" in auth) return auth.response;
  const actorId = auth.session.user.id;

  if (!z.string().uuid().safeParse(params.id).success) return err(404, "NOT_FOUND", "Person not found");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err(422, "VALIDATION", parsed.error.issues[0].message);
  const { status, reason } = parsed.data;

  const user = await prisma.user.findUnique({ where: { id: params.id }, select: { id: true, role: true, status: true } });
  if (!user) return err(404, "NOT_FOUND", "Person not found");
  if (user.id === actorId) return err(409, "CONFLICT", "You can't change your own account");
  if (status !== "ACTIVE" && user.role !== "USER") {
    return err(409, "CONFLICT", "Remove this person from the team first, then suspend or ban them");
  }
  if (user.status === status) return NextResponse.json({ ok: true });

  const changed = await prisma.$transaction(async (tx) => {
    // Matches on what was just read, so a role or status changed by another
    // admin in the meantime isn't overwritten.
    const { count } = await tx.user.updateMany({ where: { id: user.id, role: user.role, status: user.status }, data: { status } });
    if (count === 0) return false;
    await tx.auditLog.create({
      data: {
        actorUserId: actorId,
        action: ACTION[status],
        entityType: "User",
        entityId: user.id,
        metadata: { from: user.status, to: status, ...(reason ? { reason } : {}) },
      },
    });
    return true;
  });
  if (!changed) return err(409, "CONFLICT", "This account was just changed by someone else. Reload and try again");
  return NextResponse.json({ ok: true });
}
