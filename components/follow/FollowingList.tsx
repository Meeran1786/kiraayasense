"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing, GitCompareArrows, X } from "lucide-react";
import { useT } from "@/lib/i18n/client";

export interface FollowRow {
  id: string;
  label: string;
  path: string;
}

/** Saved comparisons and followed places on your own profile, each with a remove button. */
export function FollowingList({ follows, comparisons }: { follows: FollowRow[]; comparisons: FollowRow[] }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-6">
      {comparisons.length > 0 && <List title={t("follow.savedTitle")} rows={comparisons} api="/api/me/comparisons" icon="compare" />}
      {follows.length > 0 && <List title={t("follow.listTitle")} rows={follows} api="/api/me/follows" icon="follow" />}
    </div>
  );
}

function List({ title, rows, api, icon }: { title: string; rows: FollowRow[]; api: string; icon: "compare" | "follow" }) {
  const t = useT();
  const [items, setItems] = useState(rows);
  const Icon = icon === "compare" ? GitCompareArrows : BellRing;

  const remove = async (row: FollowRow) => {
    setItems((all) => all.filter((r) => r.id !== row.id));
    const res = await fetch(`${api}?id=${row.id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) setItems(rows);
  };
  if (items.length === 0) return null;

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-[var(--ks-text)]">{title}</h2>
      <ul className="divide-y rounded-xl border" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
        {items.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-2" style={{ borderColor: "var(--ks-border)" }}>
            <Icon size={15} className="shrink-0 text-[var(--ks-text-faint)]" />
            <Link href={r.path} className="min-w-0 flex-1 truncate py-1 text-sm text-[var(--ks-text)] hover:underline">
              {r.label}
            </Link>
            <button type="button" onClick={() => remove(r)} aria-label={t("follow.remove", { name: r.label })} className="rounded-full p-2 text-[var(--ks-text-faint)] hover:text-[var(--ks-text)]">
              <X size={15} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
