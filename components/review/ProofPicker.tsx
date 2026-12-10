"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, FileText, Loader2, Lock, Trash2, XCircle } from "lucide-react";
import { uploadFile } from "@/lib/uploadClient";
import { compressImage } from "@/lib/imageCompress";
import type { DraftProof } from "@/lib/reviewDraft";
import { useT } from "@/lib/i18n/client";
import { MAX_PROOFS, PROOF_TYPES, PROOF_TYPE_LABELS, type ProofType } from "@/lib/reviewValidation";
import { brand } from "@/lib/brand";

export type ProofEntry = { proofType: ProofType; storageKey: string; consented: true };

interface Item {
  id: string;
  name: string;
  /** "queued": chosen while signed out; kept on the device and sent after sign-in. */
  status: "compressing" | "queued" | "uploading" | "done" | "error";
  progress: number;
  file?: File;
  storageKey?: string;
  error?: string;
  proofType: ProofType;
  consented: boolean;
}

const makeId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `p-${Date.now()}-${Math.random().toString(36).slice(2)}`;

/**
 * The short review's proof box: one tap opens the phone's gallery or camera
 * roll (or drop files on it on a computer). Photos are shrunk on the device
 * first (lib/imageCompress.ts). Each upload needs a type and the reviewer's
 * consent (DPDP) before it counts. Proof is only ever seen by moderators.
 *
 * Signed-out visitors can choose files too: they are kept on the device
 * (`canUpload` false, reported through onQueuedChange) and sent once the
 * visitor has signed in and the form comes back with them as `initialFiles`.
 */
export function ProofPicker({
  defaultProofType,
  onChange,
  title,
  canUpload = true,
  initialFiles,
  onQueuedChange,
}: {
  defaultProofType: ProofType;
  onChange: (proofs: ProofEntry[]) => void;
  title?: string;
  canUpload?: boolean;
  initialFiles?: DraftProof[];
  onQueuedChange?: (proofs: DraftProof[]) => void;
}) {
  const t = useT();
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const restored = useRef(false);

  useEffect(() => {
    onQueuedChange?.(
      items.filter((i) => i.status === "queued" && i.file).map((i) => ({ file: i.file!, proofType: i.proofType, consented: i.consented }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // Files a signed-out visitor chose earlier: send them now if signed in, else keep them queued.
  useEffect(() => {
    if (restored.current || !initialFiles?.length) return;
    restored.current = true;
    const fresh: Item[] = initialFiles.slice(0, MAX_PROOFS).map((d) => ({
      id: makeId(),
      name: d.file.name,
      status: canUpload ? "uploading" : "queued",
      progress: 0,
      proofType: d.proofType,
      consented: d.consented,
      file: d.file,
    }));
    setItems(fresh);
    if (canUpload) fresh.forEach((item) => void send(item, item.file!));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFiles, canUpload]);

  useEffect(() => {
    onChange(
      items
        .filter((i) => i.status === "done" && i.storageKey && i.consented)
        .map((i) => ({ proofType: i.proofType, storageKey: i.storageKey!, consented: true as const }))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const patch = (id: string, p: Partial<Item>) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const send = async (item: Item, file: File) => {
    patch(item.id, { status: "uploading", progress: 0 });
    try {
      const storageKey = await uploadFile(file, "VERIFICATION_PROOF", (pct) => patch(item.id, { progress: pct }));
      patch(item.id, { status: "done", storageKey, progress: 100, file: undefined });
    } catch (err) {
      patch(item.id, { status: "error", error: err instanceof Error ? err.message : "Upload failed" });
    }
  };

  const add = async (files: File[]) => {
    const usable = files.filter((f) => f.type.startsWith("image/") || f.type === "application/pdf");
    const fresh: Item[] = usable.slice(0, MAX_PROOFS - items.length).map((f) => ({
      id: makeId(),
      name: f.name,
      status: "compressing",
      progress: 0,
      proofType: defaultProofType,
      consented: false,
    }));
    setItems((prev) => [...prev, ...fresh]);
    for (const [n, item] of fresh.entries()) {
      const file = await compressImage(usable[n]);
      if (canUpload) await send(item, file);
      else patch(item.id, { status: "queued", file, name: file.name });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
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
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files?.length) add(Array.from(e.dataTransfer.files));
          }}
          className="flex min-h-[64px] flex-col gap-2 rounded-xl border-[1.5px] border-dashed px-4 py-3 text-start transition-opacity hover:opacity-90"
          style={{
            borderColor: dragging ? "var(--ks-verified)" : "var(--ks-border-strong)",
            background: dragging ? "color-mix(in oklch, var(--ks-verified) 10%, var(--ks-bg-elevated))" : "var(--ks-bg-elevated)",
          }}
        >
          <span className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
            style={{ background: "color-mix(in oklch, var(--ks-success) 16%, transparent)" }}
          >
            <FileText size={20} style={{ color: brand.success }} />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-semibold text-[var(--ks-text)]">{items.length ? t("proof.addAnother") : title ?? t("proof.title")}</span>
            <span className="text-xs text-[var(--ks-text-muted)]">{t("proof.hint")}</span>
          </span>
          </span>
          {/* The privacy promise sits inside the box, where the decision to upload is made. */}
          <span
            className="flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium leading-snug"
            style={{ background: "color-mix(in oklch, var(--ks-verified) 12%, transparent)", color: "var(--ks-text)" }}
          >
            <Lock size={12} className="mt-0.5 shrink-0" style={{ color: "var(--ks-verified)" }} />
            {t("proof.private")}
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
                {(item.status === "uploading" || item.status === "compressing") && (
                  <Loader2 size={16} className="shrink-0 animate-spin text-[var(--ks-text-muted)]" />
                )}
                {item.status === "queued" && <Clock size={16} className="shrink-0 text-[var(--ks-text-muted)]" />}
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
              {item.status === "queued" && <p className="text-[11px] text-[var(--ks-text-muted)]">{t("proof.queued")}</p>}
              {(item.status === "done" || item.status === "queued") && (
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
              {(item.status === "done" || item.status === "queued") && !item.consented && (
                <p className="text-[11px]" style={{ color: "var(--ks-warn)" }}>Tick the box above, or this proof won&apos;t be sent.</p>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-center gap-1.5 text-xs text-[var(--ks-text-muted)]">
        <Lock size={13} className="shrink-0" /> {t("proof.moderatorsOnly")}
      </p>
    </div>
  );
}
