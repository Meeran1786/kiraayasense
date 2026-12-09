"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { brand, brandGradient } from "@/lib/brand";

interface ProofLink {
  id: string;
  label: string;
  href: string;
}

/** Approve or reject proof that a reviewer added to their published review. */
export function ProofCheckActions({ reviewId, proofs }: { reviewId: string; proofs: ProofLink[] }) {
  const router = useRouter();
  const [approved, setApproved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const decide = async (approvedProofIds: string[]) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/admin/reviews/${reviewId}/proofs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approvedProofIds }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setError(data?.error?.message ?? "Could not save the decision");
      return;
    }
    router.refresh();
  };

  return (
    <div className="mt-4 flex flex-col gap-3 border-t pt-3" style={{ borderColor: "var(--ks-border)" }}>
      {proofs.map((p) => (
        <label key={p.id} className="flex items-center gap-2 text-xs text-[var(--ks-text-muted)]">
          <input
            type="checkbox"
            checked={approved.includes(p.id)}
            onChange={(e) => setApproved((prev) => (e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)))}
          />
          Genuine and matches this business:{" "}
          <a href={p.href} target="_blank" className="underline">
            {p.label}
          </a>
        </label>
      ))}
      {error && <p className="text-xs" style={{ color: brand.danger }}>{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || approved.length === 0}
          onClick={() => decide(approved)}
          className="flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"
          style={{ background: brandGradient }}
        >
          {busy && <Loader2 size={14} className="animate-spin" />}
          Mark review Verified
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => decide([])}
          className="rounded-xl border border-[var(--ks-border-strong)] px-4 py-2 text-xs font-semibold text-[var(--ks-text)]"
        >
          Reject proof
        </button>
      </div>
    </div>
  );
}
