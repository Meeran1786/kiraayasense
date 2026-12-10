"use client";

import { LogOut } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { useT } from "@/lib/i18n/client";

/** Sign out at the foot of the profile; on phones the header has no room for it. */
export function SignOutButton() {
  const { signOut } = useAuth();
  const t = useT();
  return (
    <button
      type="button"
      onClick={signOut}
      className="flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold text-[var(--ks-text)] transition-colors hover:bg-white/5"
      style={{ borderColor: "var(--ks-border-strong)" }}
    >
      <LogOut size={14} />
      {t("nav.signOut")}
    </button>
  );
}
