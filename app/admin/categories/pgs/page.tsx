import Link from "next/link";
import { lastPgMove, pgCandidates } from "@/lib/db/pgMoves";
import { PgMoves } from "./PgMoves";

export const metadata = { title: "PGs filed elsewhere — KiraayaSense admin" };

/** Listings whose name says PG but that sit under Hostel, a hotel category or flats. */
export default async function PgMovesPage() {
  const [candidates, last] = await Promise.all([pgCandidates(), lastPgMove()]);
  return (
    <div>
      <Link href="/admin/categories" className="text-xs text-[var(--ks-text-muted)] underline">
        ← Categories
      </Link>
      <h1 className="mt-2 text-xl font-bold text-[var(--ks-text)]">PGs filed elsewhere</h1>
      <p className="mt-1 max-w-2xl text-sm text-[var(--ks-text-muted)]">
        These listings say PG or paying guest in their name but were imported as hostels, hotels or flats. Untick any
        that aren&apos;t PGs, then move the rest. You can undo the last move.
      </p>
      <PgMoves
        candidates={candidates}
        last={last ? { count: last.log.count, at: last.at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) } : null}
      />
    </div>
  );
}
