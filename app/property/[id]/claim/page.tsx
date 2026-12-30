import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ClaimForm } from "@/components/property/ClaimForm";
import { SignInPrompt } from "@/components/auth/SignInPrompt";
import { Footer } from "@/components/layout/Footer";
import { GrowthKit } from "@/components/owner/GrowthKit";
import { hasPendingClaim } from "@/lib/owner";
import { getT } from "@/lib/i18n/server";
import { BadgeCheck, Check, CheckCircle2 } from "lucide-react";
import { brand } from "@/lib/brand";

export const metadata = { title: "Claim this listing — KiraayaSense" };

export default async function ClaimPage({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const property = await prisma.property.findFirst({
    where: { id: params.id, status: "APPROVED" },
    include: { locality: true },
  });
  if (!property) notFound();
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const t = getT();
  const verified = property.claimStatus === "VERIFIED";
  const mine = verified && !!userId && property.claimedByUserId === userId;
  const sent = !verified && !!userId && (await hasPendingClaim(userId, property.id));

  return (
    <main style={{ background: brand.navy, minHeight: "100vh" }}>
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <div>
          <Link href={`/property/${property.id}`} className="text-xs text-[var(--ks-text-muted)] hover:underline">
            ← {property.name}
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-[var(--ks-text)]">{t("claim.title", { name: property.name })}</h1>
          <p className="mt-1 text-sm text-[var(--ks-text-muted)]">
            {property.locality.name}, {property.district}
          </p>
        </div>
        {!verified && <Steps current={sent ? 3 : 2} labels={[t("claim.s1"), t("claim.s2"), t("claim.s3")]} />}

        {mine ? (
          <Link href={`/owner/${property.id}`} className="flex items-center gap-2 rounded-xl border p-5 text-sm font-semibold text-[var(--ks-text)]" style={card}>
            <BadgeCheck size={18} style={{ color: "var(--ks-success)" }} /> {t("prop.youManage")} · {t("biz.dashboardCta")} →
          </Link>
        ) : verified ? (
          <p className="text-sm text-[var(--ks-text-muted)]">{t("claim.taken")}</p>
        ) : sent ? (
          <>
            <section className="rounded-xl border p-5" style={{ ...card, borderColor: "color-mix(in oklch, var(--ks-success) 45%, transparent)" }} role="status">
              <h2 className="flex items-center gap-2 text-base font-bold text-[var(--ks-text)]">
                <CheckCircle2 size={20} className="shrink-0" style={{ color: "var(--ks-success)" }} /> {t("claim.sentTitle")}
              </h2>
              <p className="mt-1 text-sm text-[var(--ks-text-muted)]">{t("claim.sentBody")}</p>
            </section>
            <GrowthKit propertyId={property.id} name={property.name} />
          </>
        ) : userId ? (
          <ClaimForm propertyId={property.id} />
        ) : (
          <SignInPrompt text={t("claim.signIn")} callbackUrl={`/property/${property.id}/claim`} />
        )}
      </div>
      <Footer />
    </main>
  );
}

const card = { borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" };

/** Find → verify → Growth Kit. */
function Steps({ current, labels }: { current: number; labels: string[] }) {
  return (
    <ol className="grid grid-cols-3 gap-2">
      {labels.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n <= current;
        return (
          <li key={label} aria-current={n === current ? "step" : undefined} className="flex flex-col gap-1.5 border-t-4 pt-2" style={{ borderColor: on ? "var(--ks-coral)" : "var(--ks-border)" }}>
            <span className="flex items-start gap-1 text-xs font-semibold" style={{ color: on ? "var(--ks-text)" : "var(--ks-text-faint)" }}>
              {done ? <Check size={14} className="shrink-0" style={{ color: "var(--ks-success)" }} /> : `${n}.`} {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
