"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { PgCandidate } from "@/lib/db/pgMoves";
import { brandGradient } from "@/lib/brand";

export function PgMoves({ candidates, last }: { candidates: PgCandidate[]; last: { count: number; at: string } | null }) {
  const router = useRouter();
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const cities = useMemo(() => {
    const by = new Map<string, PgCandidate[]>();
    for (const c of candidates) by.set(c.district, [...(by.get(c.district) ?? []), c]);
    return Array.from(by.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [candidates]);
  const moving = candidates.filter((c) => !keep.has(c.id)).length;

  const toggle = (id: string) =>
    setKeep((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const run = async (body: object, done: (n: number) => string) => {
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/admin/categories/pgs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    setMessage(res?.ok ? done(data.count) : data?.error?.message ?? "Something went wrong. Nothing was changed.");
    router.refresh();
  };

  return (
    <div className="mt-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || moving === 0}
          onClick={() => run({ action: "MOVE", keep: Array.from(keep) }, (n) => `${n.toLocaleString("en-IN")} listings moved to PG.`)}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50"
          style={{ background: brandGradient }}
        >
          {busy && <Loader2 size={14} className="animate-spin" />}
          Move {moving.toLocaleString("en-IN")} to PG
        </button>
        {last && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run({ action: "UNDO" }, (n) => `${n.toLocaleString("en-IN")} listings put back.`)}
            className="rounded-xl border px-4 py-2 text-sm font-semibold text-[var(--ks-text)] disabled:opacity-50"
            style={{ borderColor: "var(--ks-border-strong)" }}
          >
            Undo last move ({last.count.toLocaleString("en-IN")}, {last.at})
          </button>
        )}
        {message && <span role="status" className="text-sm text-[var(--ks-text-muted)]">{message}</span>}
      </div>

      {candidates.length === 0 && (
        <p className="rounded-xl border p-8 text-center text-sm text-[var(--ks-text-faint)]" style={{ borderColor: "var(--ks-border)" }}>
          Every PG is filed under PG.
        </p>
      )}
      {cities.map(([city, rows], i) => (
        <details key={city} open={i === 0} className="rounded-xl border" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--ks-text)]">
            {city} ({rows.length.toLocaleString("en-IN")})
          </summary>
          <ul className="border-t" style={{ borderColor: "var(--ks-border)" }}>
            {rows.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 px-4 py-1.5 text-sm hover:bg-white/5">
                  <input type="checkbox" checked={!keep.has(c.id)} onChange={() => toggle(c.id)} className="h-4 w-4 shrink-0 accent-[var(--ks-coral)]" />
                  <span className="min-w-0 flex-1 text-[var(--ks-text)]">
                    {c.name} <span className="text-xs text-[var(--ks-text-faint)]">{c.locality}</span>
                  </span>
                  <span className="shrink-0 text-xs text-[var(--ks-text-muted)]">now {c.category}</span>
                </label>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
