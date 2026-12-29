import Link from "next/link";
import { brand } from "@/lib/brand";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata = { title: "Account blocked — KiraayaSense", robots: { index: false } };

/** Where a suspended or banned person lands after Google sign-in (lib/auth.ts). */
export default function AccountBlockedPage() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-4 text-center" style={{ background: brand.navy }}>
      <h1 className="text-xl font-bold text-[var(--ks-text)]">This account can&apos;t sign in</h1>
      <p className="max-w-md text-sm text-[var(--ks-text-muted)]">
        It has been suspended or banned for breaking our <Link href="/terms" className="underline">terms of use</Link>. You can still read
        reviews without signing in.
      </p>
      <p className="max-w-md text-sm text-[var(--ks-text-muted)]">
        If you think this is a mistake, write to{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a> from the email address you sign in with.
      </p>
      <Link href="/" className="mt-2 text-sm font-semibold text-[var(--ks-text)] underline">Back to KiraayaSense</Link>
    </main>
  );
}
