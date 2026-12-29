import Link from "next/link";
import { getServerSession } from "next-auth";
import type { Prisma, UserStatus } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PersonActions } from "./PersonActions";

export const metadata = { title: "People and bans — KiraayaSense admin" };

const PAGE = 50;
const STATUS: Record<UserStatus, { label: string; color: string }> = {
  ACTIVE: { label: "Active", color: "var(--ks-text-muted)" },
  SUSPENDED: { label: "Suspended", color: "var(--ks-warn)" },
  BANNED: { label: "Banned", color: "var(--ks-danger)" },
};
const fmt = (d: Date) => d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

/** Every account, searchable, with suspend / ban / restore. Super admins only (middleware.ts). */
export default async function PeoplePage({ searchParams }: { searchParams: { q?: string; status?: string; page?: string } }) {
  const session = await getServerSession(authOptions);
  const q = (searchParams.q ?? "").trim().slice(0, 100);
  const status = searchParams.status && searchParams.status in STATUS ? (searchParams.status as UserStatus) : undefined;
  const page = Math.max(1, Math.floor(Number(searchParams.page)) || 1);
  const where: Prisma.UserWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { displayName: { contains: q, mode: "insensitive" } },
            { primaryEmail: { contains: q, mode: "insensitive" } },
            { handle: { contains: q.toLowerCase() } },
          ],
        }
      : {}),
  };
  const [people, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: {
        id: true, displayName: true, primaryEmail: true, handle: true, role: true, status: true, createdAt: true,
        _count: { select: { reviews: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  const blockedIds = people.filter((p) => p.status !== "ACTIVE").map((p) => p.id);
  const log = await prisma.auditLog.findMany({
    where: { entityType: "User", entityId: { in: blockedIds }, action: { in: ["USER_SUSPENDED", "USER_BANNED"] } },
    orderBy: { createdAt: "desc" },
    include: { actor: { select: { displayName: true } } },
  });
  const lastBlock = new Map<string, (typeof log)[number]>();
  for (const l of log) if (!lastBlock.has(l.entityId)) lastBlock.set(l.entityId, l);

  const pages = Math.max(1, Math.ceil(total / PAGE));
  const qs = (p: number) => `/admin/people?${new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), page: String(p) })}`;
  const inputCls = "rounded-lg border border-[var(--ks-border-strong)] bg-transparent px-2.5 py-1.5 text-sm text-[var(--ks-text)]";

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold text-[var(--ks-text)]">People and bans</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--ks-text-muted)]">
          A suspended or banned person is signed out at once and can&apos;t sign in or post until you restore them. Use suspend while you
          look into something, and ban for good. Their public profile is hidden, but reviews already published stay up unless you remove
          them.
        </p>
      </div>

      <form className="flex flex-wrap items-center gap-2 text-xs text-[var(--ks-text-muted)]">
        <input name="q" defaultValue={q} placeholder="Name, email or handle" aria-label="Search people" className={`${inputCls} w-64`} />
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className={inputCls}>
          <option value="">Everyone</option>
          {Object.entries(STATUS).map(([value, s]) => (
            <option key={value} value={value}>{s.label}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg border px-3 py-1.5 text-sm text-[var(--ks-text)] hover:bg-white/5" style={{ borderColor: "var(--ks-border-strong)" }}>
          Search
        </button>
        <span className="ms-auto">{total.toLocaleString("en-IN")} {total === 1 ? "person" : "people"}</span>
      </form>

      <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--ks-border)" }}>
        <table className="w-full text-left text-sm">
          <thead style={{ background: "var(--ks-bg-elevated)" }}>
            <tr className="text-xs uppercase tracking-wide text-[var(--ks-text-faint)]">
              <th className="px-4 py-2.5">Person</th>
              <th className="px-4 py-2.5">Joined</th>
              <th className="px-4 py-2.5">Reviews</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {people.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--ks-text-faint)]">Nobody matches this search.</td>
              </tr>
            )}
            {people.map((p) => {
              const block = lastBlock.get(p.id);
              const reason = (block?.metadata as { reason?: string } | null)?.reason;
              return (
                <tr key={p.id} className="border-t align-top" style={{ borderColor: "var(--ks-border)" }}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-[var(--ks-text)]">
                      {p.handle && p.status === "ACTIVE" ? <Link href={`/u/${p.handle}`} className="hover:underline">{p.displayName}</Link> : p.displayName}
                    </p>
                    <p className="text-xs text-[var(--ks-text-muted)]">{p.primaryEmail}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-[var(--ks-text-faint)]">{fmt(p.createdAt)}</td>
                  <td className="px-4 py-2.5 text-[var(--ks-text-muted)]">{p._count.reviews}</td>
                  <td className="max-w-xs px-4 py-2.5">
                    <span className="font-medium" style={{ color: STATUS[p.status].color }}>{STATUS[p.status].label}</span>
                    {block && (
                      <p className="text-xs text-[var(--ks-text-faint)]">
                        {fmt(block.createdAt)} by {block.actor.displayName}{reason ? `: ${reason}` : ""}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-end">
                    {p.id === session?.user?.id ? (
                      <span className="text-xs text-[var(--ks-text-faint)]">You</span>
                    ) : p.role !== "USER" && p.status === "ACTIVE" ? (
                      <Link href="/admin/team" className="text-xs text-[var(--ks-text-faint)] underline">Team member</Link>
                    ) : (
                      <PersonActions userId={p.id} name={p.displayName} status={p.status} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm text-[var(--ks-text-muted)]">
          {page > 1 ? <Link href={qs(page - 1)} className="underline">← Newer</Link> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={qs(page + 1)} className="underline">Older →</Link> : <span />}
        </div>
      )}
    </div>
  );
}
