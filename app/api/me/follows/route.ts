import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MAX_FOLLOWS, resolveTarget } from "@/lib/follows";

const schema = z.object({
  target: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("BUSINESS"), propertyId: z.string().uuid() }),
    z.object({ kind: z.literal("LOCALITY"), localityId: z.string().uuid() }),
    z.object({ kind: z.literal("CITY"), district: z.string().min(1).max(100), state: z.string().min(1).max(100).optional() }),
  ]),
  on: z.boolean(),
});

const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });

/** POST /api/me/follows { target, on } → { following }: follow or unfollow a business, locality or city. */
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return fail(401, "UNAUTHENTICATED", "Sign in first");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(422, "VALIDATION", "Invalid request");

  const target = await resolveTarget(parsed.data.target);
  if (!target) return fail(404, "NOT_FOUND", "Not found");
  if (!parsed.data.on) {
    await prisma.follow.deleteMany({ where: { userId, key: target.key } });
    return NextResponse.json({ following: false });
  }
  if ((await prisma.follow.count({ where: { userId } })) >= MAX_FOLLOWS) return fail(409, "LIMIT", `You can follow up to ${MAX_FOLLOWS} places`);
  await prisma.follow.createMany({ data: [{ userId, ...target }], skipDuplicates: true });
  return NextResponse.json({ following: true });
}

/** DELETE /api/me/follows?id=…: remove one from the profile list. */
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) return fail(401, "UNAUTHENTICATED", "Sign in first");
  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get("id"));
  if (!id.success) return fail(422, "VALIDATION", "Invalid request");
  await prisma.follow.deleteMany({ where: { id: id.data, userId } });
  return NextResponse.json({ ok: true });
}
