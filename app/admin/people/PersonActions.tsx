"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const btnCls = "rounded-full border px-2.5 py-1 text-xs hover:bg-white/5 disabled:opacity-50";
const border = { borderColor: "var(--ks-border-strong)" };

/** Suspend, ban or restore one account. Suspending and banning need a reason. */
export function PersonActions({ userId, name, status }: { userId: string; name: string; status: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"SUSPENDED" | "BANNED" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (next: string) => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/admin/people/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next, reason: next === "ACTIVE" ? "" : reason }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = await res?.json().catch(() => null);
      return setError(data?.error?.message ?? "Could not save this change.");
    }
    setPending(null);
    setReason("");
    router.refresh();
  };

  return (
    <div className="flex flex-col items-end gap-2 text-[var(--ks-text-muted)]">
      {pending ? (
        <>
          <textarea
            autoFocus
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label={`Reason to ${pending === "BANNED" ? "ban" : "suspend"} ${name}`}
            placeholder="Reason, for the activity log (at least 10 characters)"
            className="w-64 rounded-lg border bg-transparent px-2.5 py-2 text-xs text-[var(--ks-text)]"
            style={border}
          />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => { setPending(null); setError(null); }} className={btnCls} style={border}>
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || reason.trim().length < 10}
              onClick={() => save(pending)}
              className={`${btnCls} font-semibold text-red-400`}
              style={border}
            >
              {pending === "BANNED" ? "Ban" : "Suspend"} {name}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          {status !== "ACTIVE" && (
            <button type="button" disabled={busy} onClick={() => save("ACTIVE")} className={btnCls} style={border}>
              Restore
            </button>
          )}
          {status === "ACTIVE" && (
            <button type="button" onClick={() => setPending("SUSPENDED")} className={btnCls} style={border}>
              Suspend
            </button>
          )}
          {status !== "BANNED" && (
            <button type="button" onClick={() => setPending("BANNED")} className={`${btnCls} text-red-400`} style={border}>
              Ban
            </button>
          )}
        </div>
      )}
      {error && <span className="max-w-64 text-end text-xs text-red-400">{error}</span>}
    </div>
  );
}
