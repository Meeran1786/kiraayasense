"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload, X } from "lucide-react";
import { ProofPicker, type ProofEntry } from "./ProofPicker";
import { brand } from "@/lib/brand";

const UPGRADE_POINTS = 7; // 3 → 10, see PROOF_UPGRADE_POINTS in lib/rewards.ts

/**
 * On the reviewer's own profile, under a review without proof: "Add proof ·
 * +7 points". A moderator checks the proof; once approved the review gets the
 * Verified badge and counts fully toward the business's score.
 */
export function AddProofButton({ reviewId, businessName, published }: { reviewId: string; businessName: string; published: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [proofs, setProofs] = useState<ProofEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!proofs.length || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/reviews/${reviewId}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proofStorageKeys: proofs }),
    });
    setBusy(false);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setError(body?.error?.message ?? "Could not add the proof");
      return;
    }
    setOpen(false);
    router.refresh();
  };

  return (
    <div
      id={`add-proof-${reviewId}`}
      className="mt-3 flex flex-col gap-2.5 rounded-lg p-3"
      style={{ background: "color-mix(in oklch, var(--ks-warn) 12%, transparent)" }}
    >
      <p className="text-xs text-[var(--ks-text-muted)]">
        {published
          ? `This review shows as Unverified and earns 3 points. Add a bill or payment proof to make it Verified and earn ${UPGRADE_POINTS} more.`
          : `Add a bill or payment proof so your review is published as Verified (10 points instead of 3).`}
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold text-white"
          style={{ background: brand.success }}
        >
          <Upload size={16} /> Add proof · +{UPGRADE_POINTS} points
        </button>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-[var(--ks-text)]">Proof for {businessName}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Cancel" className="p-1 text-[var(--ks-text-muted)]">
              <X size={16} />
            </button>
          </div>
          <ProofPicker defaultProofType="INVOICE_RECEIPT" onChange={setProofs} title="Choose a bill, receipt or screenshot" />
          {error && <p className="text-xs" style={{ color: brand.danger }}>{error}</p>}
          <button
            type="button"
            onClick={send}
            disabled={!proofs.length || busy}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-bold text-white disabled:opacity-40"
            style={{ background: brand.success }}
          >
            {busy && <Loader2 size={14} className="animate-spin" />} Send for a check
          </button>
        </div>
      )}
    </div>
  );
}
