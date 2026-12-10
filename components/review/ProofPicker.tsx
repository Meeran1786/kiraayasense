"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Loader2, Lock, Trash2, XCircle } from "lucide-react";
import { uploadFile } from "@/lib/uploadClient";
import { MAX_PROOFS, PROOF_TYPES, PROOF_TYPE_LABELS, type ProofType } from "@/lib/reviewValidation";
import { brand } from "@/lib/brand";

export type ProofEntry = { proofType: ProofType; storageKey: string; consented: true };

interface Item {
  id: string;
  name: string;
  status: "uploading" | "done" | "error";
  progress: number;
  storageKey?: string;
  error?: string;
  proofType: ProofType;
  consented: boolean;
}

const makeId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `p-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * The short review's proof box: one tap opens the file picker. Each upload
 * needs a type and the reviewer's consent (DPDP) before it counts. Proof is
 * only ever seen by moderators.
 */
export function ProofPicker({
  defaultProofType,
  onChange,
  title = "Upload bill, receipt or payment screenshot",
}: {
  defaultProofType: ProofType;
  onChange: (proofs: ProofEntry[]) => void;
  title?: string;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onChange(
      items
        .filter((i) => i.status === "done" && i.storageKey && i.consented)
        .map((i) => ({ proofType: i.proofType, storageKey: i.storageKey!, consented: true as const }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const patch = (id: string, p: Partial<Item>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const add = async (files: File[]) => {
    const fresh: Item[] = files.slice(0, MAX_PROOFS - items.length).map((f) => ({
      id: makeId(),
      name: f.name,
      status: "uploading",
      progress: 0,
      proofType: defaultProofType,
      consented: false,
    }));
    setItems((prev) => [...prev, ...fresh]);
    for (const [n, item] of fresh.entries()) {
      try {
        const storageKey = await uploadFile(files[n], "VERIFICATION_PROOF", (pct) => patch(item.id, { progress: pct }));
        patch(item.id, { status: "done", storageKey, progress: 100 });
      } catch (err) {
        patch(item.id, { status: "error", error: err instanceof Error ? err.message : "Upload failed" });
      }
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) add(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      {items.length < MAX_PROOFS && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex min-h-[64px] items-center gap-3 rounded-xl border-[1.5px] border-dashed px-4 py-3 text-left transition-opacity hover:opacity-90"
          style={{ borderColor: "var(--ks-border-strong)", background: "var(--ks-bg-elevated)" }}
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "color-mix(in oklch, var(--ks-success) 16%, transparent)" }}
          >
            <FileText size={20} style={{ color: brand.success }} />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-semibold text-[var(--ks-text)]">{items.length ? "Add another proof" : title}</span>
            <span className="text-xs text-[var(--ks-text-muted)]">Rent agreement, fee receipt, UPI screenshot, invoice · JPG, PNG or PDF</span>
          </span>
        </button>
      )}

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 rounded-lg border px-3 py-2.5"
              style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated-2)" }}
            >
              <div className="flex items-center gap-2">
                <FileText size={16} className="shrink-0 text-[var(--ks-text-muted)]" />
                <p className="min-w-0 flex-1 truncate text-xs text-[var(--ks-text)]">{item.name}</p>
                {item.status === "uploading" && <Loader2 size={16} className="shrink-0 animate-spin text-[var(--ks-text-muted)]" />}
                {item.status === "done" && <CheckCircle2 size={16} className="shrink-0" style={{ color: brand.success }} />}
                {item.status === "error" && <XCircle size={16} className="shrink-0" style={{ color: brand.danger }} />}
                <button
                  type="button"
                  onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                  aria-label="Remove file"
                  className="p-1 text-[var(--ks-text-faint)] hover:text-[var(--ks-danger)]"
                >
                  <Trash2 size={14} />
                </button>
              </div>
              {item.status === "uploading" && (
                <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: "var(--ks-border)" }}>
                  <div className="h-1 rounded-full" style={{ width: `${item.progress}%`, background: brand.success }} />
                </div>
              )}
              {item.status === "error" && <p className="text-[11px]" style={{ color: brand.danger }}>{item.error}</p>}
              {item.status === "done" && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    value={item.proofType}
                    onChange={(e) => patch(item.id, { proofType: e.target.value as ProofType })}
                    aria-label="What is this proof?"
                    className="rounded-md border bg-transparent px-2 py-1.5 text-xs text-[var(--ks-text)]"
                    style={{ borderColor: "var(--ks-border)" }}
                  >
                    {PROOF_TYPES.map((v) => (
                      <option key={v} value={v} className="bg-[var(--ks-bg-elevated)]">
                        {PROOF_TYPE_LABELS[v]}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-[11px] text-[var(--ks-text-muted)]">
                    <input type="checkbox" checked={item.consented} onChange={(e) => patch(item.id, { consented: e.target.checked })} />
                    I agree KiraayaSense uses this only to verify my review
                  </label>
                </div>
              )}
              {item.status === "done" && !item.consented && (
                <p className="text-[11px]" style={{ color: "var(--ks-warn)" }}>Tick the box above, or this proof won&apos;t be sent.</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-center gap-1.5 text-xs text-[var(--ks-text-muted)]">
        <Lock size={13} className="shrink-0" /> Only our moderators see it. Never shown publicly.
      </p>
    </div>
  );
}
