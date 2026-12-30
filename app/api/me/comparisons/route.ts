import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MAX_COMPARE } from "@/lib/compare-limits";
import { MAX_FOLLOWS, MAX_SAVED_COMPARISONS, followKey } from "@/lib/follows";
import { VALID_NAME_WHERE } from "@/lib/businessName";

const schema = z.object({ ids: z.array(z.string().uuid()).min(2).max(MAX_COMPARE) });
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/**
 * POST /api/me/comparisons { ids }: keeps this comparison on the account and
 * follows each business in it, which is what sends the review and rent alerts.
 */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return fail(401, "UNAUTHENTICATED", "Sign in first");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "VALIDATION", "Pick 2 or 3 places to compare");

  const found = await prisma.property.findMany({
    where: { id: { in: parsed.data.ids }, status: "APPROVED", ...VALID_NAME_WHERE },
    select: { id: true, name: true },
  });
  if (found.length < 2) return fail(404, "NOT_FOUND", "These places are no longer listed");
  const [saved, followed] = await Promise.all([
    prisma.savedComparison.count({ where: { userId } }),
    prisma.follow.count({ where: { userId } }),
  ]);
  if (saved >= MAX_SAVED_COMPARISONS || followed + found.length > MAX_FOLLOWS)
    return fail(409, "LIMIT", "You have saved a lot already. Remove some on your profile first.");

  const ids = found.map((p) => p.id).sort();
  await prisma.$transaction([
    prisma.savedComparison.createMany({ data: [{ userId, key: ids.join(","), propertyIds: ids }], skipDuplicates: true }),
    prisma.follow.createMany({
      data: found.map((p) => ({
        userId,
        kind: "BUSINESS" as const,
        key: followKey.business(p.id),
        label: p.name,
        path: `/property/${p.id}`,
        propertyId: p.id,
      })),
      skipDuplicates: true,
    }),
  ]);
  return NextResponse.json({ saved: true }, { status: 201 });
}

/** DELETE /api/me/comparisons?id=…: remove a saved comparison. The businesses stay followed. */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return fail(401, "UNAUTHENTICATED", "Sign in first");
  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get("id"));
  if (!id.success) return fail(422, "VALIDATION", "Invalid request");
  await prisma.savedComparison.deleteMany({ where: { id: id.data, userId } });
  return NextResponse.json({ ok: true });
}
