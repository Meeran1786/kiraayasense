"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, UserCircle2, LogOut, Store, ShieldCheck, PlayCircle, LayoutDashboard, PlusCircle, BadgeCheck } from "lucide-react";
import { Bell } from "@/components/notifications/Bell";
import { useAuth } from "@/lib/authContext";
import { SignInModal } from "@/components/auth/SignInModal";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { ModeSwitch } from "@/components/layout/ModeSwitch";
import { useMode } from "@/lib/modeContext";
import { useT } from "@/lib/i18n/client";
import { hubPath } from "@/lib/hubPaths";
import { brand, brandGradient } from "@/lib/brand";

export function Header({ navCategories }: { navCategories: { slug: string; name: string }[] }) {
  const { user, signOut } = useAuth();
  const [signInOpen, setSignInOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();
  const pathname = usePathname() ?? "";
  // The home page has its own big search box, so the header one would repeat it.
  const showSearch = pathname !== "/";
  const t = useT();
  const isAdmin = user?.role === "SUPER_ADMIN" || user?.role === "MODERATOR";
  const { mode } = useMode();
  const business = mode === "business";

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search");
  };

  // The admin has its own header and sidebar (app/admin/layout.tsx).
  if (pathname.startsWith("/admin")) return null;

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b print:hidden"
        style={{ background: brand.navy, borderColor: "var(--ks-border-soft)" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-3 min-[390px]:gap-3 sm:gap-6 sm:px-6">
          <Link href={business ? "/owner" : "/"} className="shrink-0 text-lg font-bold tracking-tight">
            <span style={{ color: brand.white }}>Kiraaya</span>
            <span
              style={{
                background: brandGradient,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              Sense
            </span>
          </Link>

          <form onSubmit={handleSearch} className={`hidden flex-1 items-center gap-2 ${showSearch ? "md:flex" : ""}`}>
            <div
              className="flex flex-1 items-center gap-2 rounded-full border px-3 py-1.5"
              style={{ borderColor: "var(--ks-border-strong)" }}
            >
              <Search size={15} className="text-[var(--ks-text-muted)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("nav.search")}
                className="w-full bg-transparent text-sm text-[var(--ks-text)] placeholder:text-[var(--ks-text-faint)] focus:outline-none"
              />
            </div>
          </form>

          <nav className="hidden items-center gap-4 lg:flex">
            <Link
              href="/tutorials"
              className="flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--ks-text)] transition-colors hover:text-[var(--ks-coral)]"
            >
              <PlayCircle size={14} style={{ color: "var(--ks-coral)" }} />
              {t("nav.tutorials")}
            </Link>
            {!business && navCategories.slice(0, 2).map((c) => (
              <Link
                key={c.slug}
                href={hubPath({ top: c.slug })}
                // Only on wide screens: the Customer / Business switch needs the room more.
                className="hidden whitespace-nowrap text-xs font-medium text-[var(--ks-text-muted)] transition-colors hover:text-[var(--ks-text)] 2xl:inline"
              >
                {c.name}
              </Link>
            ))}
          </nav>

          <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
            {/* Customer / Business is a mode, not a page: it sits apart from the
                links, behind a divider, as a filled segmented switch. */}
            <span aria-hidden className="hidden h-6 border-s lg:block" style={{ borderColor: "var(--ks-border-strong)" }} />
            <ModeSwitch />
            {/* The only language picker in the header, on every screen size. */}
            {/* Signed in, the bell and profile need the room on phones. */}
            <LanguageSwitcher compact={!!user} />
            {/* No room on the narrowest phones (320px). */}
            <span className="hidden min-[350px]:block"><ThemeToggle /></span>
            {user ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                {isAdmin && (
                  <Link
                    href="/admin"
                    // Phones: no room; the profile page links to Admin instead.
                    className="hidden items-center gap-1 rounded-full border px-2 py-1.5 text-xs font-semibold text-[var(--ks-text)] hover:bg-white/5 sm:flex sm:px-2.5"
                    style={{ borderColor: "var(--ks-border-strong)" }}
                    aria-label={t("nav.admin")}
                    title={t("nav.admin")}
                  >
                    <ShieldCheck size={14} />
                    <span className="hidden lg:inline">{t("nav.admin")}</span>
                  </Link>
                )}
                <Bell />
                <Link
                  href="/profile"
                  className="flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 text-xs text-[var(--ks-text-muted)] hover:text-[var(--ks-text)]"
                  aria-label={t("nav.profile")}
                >
                  <UserCircle2 className="h-5 w-5 sm:h-4 sm:w-4" />
                  <span className="hidden sm:inline">{user.displayName}</span>
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label={t("nav.signOut")}
                  // Phones: no room in the header; sign out is on the profile page.
                  className="hidden items-center sm:flex gap-1 rounded-full border px-2 py-1.5 sm:px-3 text-xs font-semibold text-[var(--ks-text)] transition-colors hover:bg-white/5"
                  style={{ borderColor: "var(--ks-border-strong)" }}
                >
                  <LogOut size={13} />
                  <span className="hidden sm:inline">{t("nav.signOut")}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                aria-label={t("nav.signIn")}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-bold min-[390px]:px-3 text-slate-950 sm:px-4"
                style={{ background: brandGradient }}
              >
                <UserCircle2 size={14} />
                <span className="hidden min-[480px]:inline">{t("nav.signIn")}</span>
              </button>
            )}
          </div>
        </div>

        {business && (
          <nav
            aria-label={t("mode.businessNav")}
            className="border-t"
            style={{ borderColor: "var(--ks-border-soft)", background: "color-mix(in oklch, var(--ks-coral) 10%, transparent)" }}
          >
            <div className="mx-auto flex max-w-6xl items-center gap-4 overflow-x-auto px-4 py-1.5 text-xs font-semibold sm:px-6">
              <span className="flex shrink-0 items-center gap-1" style={{ color: "var(--ks-coral)" }}>
                <Store size={13} /> {t("mode.businessOn")}
              </span>
              {[
                { href: "/owner", label: t("mode.yourBusinesses"), icon: LayoutDashboard },
                { href: "/for-businesses", label: t("mode.claim"), icon: BadgeCheck },
                { href: "/business/new", label: t("biz.addCta"), icon: PlusCircle },
              ].map(({ href, label, icon: Icon }) => {
                const active = href === "/owner" ? pathname === "/owner" || pathname.startsWith("/owner/") : pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    className="flex shrink-0 items-center gap-1 whitespace-nowrap transition-colors hover:text-[var(--ks-text)]"
                    style={{ color: active ? "var(--ks-text)" : "var(--ks-text-muted)" }}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={13} /> {label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        {/* Mobile search row (not on the home page, which has its own big search). */}
        {showSearch && (
          <form onSubmit={handleSearch} className="flex items-center gap-2 border-t px-4 py-2 md:hidden" style={{ borderColor: "var(--ks-border-soft)" }}>
            <div className="flex flex-1 items-center gap-2 rounded-full border px-3 py-1.5" style={{ borderColor: "var(--ks-border-strong)" }}>
              <Search size={15} className="text-[var(--ks-text-muted)]" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("nav.searchShort")}
                className="w-full bg-transparent text-sm text-[var(--ks-text)] placeholder:text-[var(--ks-text-faint)] focus:outline-none"
              />
            </div>
          </form>
        )}
      </header>

      <SignInModal isOpen={signInOpen} onClose={() => setSignInOpen(false)} onSignedIn={() => setSignInOpen(false)} />
    </>
  );
}
