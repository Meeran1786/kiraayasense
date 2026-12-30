"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { PenLine, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/lib/authContext";
import { SignInModal } from "@/components/auth/SignInModal";
import { ReviewSubmissionModal } from "@/components/review/ReviewSubmissionModal";
import { ReferralPanel } from "@/components/rewards/ReferralPanel";
import { brand, brandGradient } from "@/lib/brand";
import type { RelationshipKey } from "@/lib/relationships";
import { useT } from "@/lib/i18n/client";

interface WriteReviewGateProps {
  propertyId: string;
  propertyName: string;
  categoryId: string;
  relationships: RelationshipKey[];
  isHousing: boolean;
  /** Sign-up bonus from lib/rewards.ts. */
  welcomePoints: number;
}

export function WriteReviewGate({ propertyId, propertyName, categoryId, relationships, isHousing, welcomePoints }: WriteReviewGateProps) {
  const { user, loading } = useAuth();
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [signInOpen, setSignInOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState<{ withProof: boolean } | null>(null);
  const [claimPoints, setClaimPoints] = useState<number | null>(null);

  // Guest-first (Dec 2026): anyone can open the form and answer it. Posting
  // still needs an account (FR-REV-1): the form asks for sign-in only at
  // "Post review", after saving the answers on the device
  // (lib/reviewDraft.ts).
  const handleWriteReviewClick = () => setReviewOpen(true);

  // Google sign-in is a real OAuth redirect (full page navigation), so the
  // form can't just resume in memory afterwards. SignInModal passes
  // `?startReview=1` as part of the OAuth callbackUrl; once the page reloads
  // this effect reopens the form, which restores the saved draft, and strips
  // the flag from the URL. Owners' invite links, QR posters and the home
  // page's "Write a Proof-Backed Review" use the same flag.
  useEffect(() => {
    if (loading || searchParams.get("startReview") !== "1") return;
    setReviewOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("startReview");
    router.replace(params.toString() ? `${pathname}?${params.toString()}` : pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, searchParams]);

  const googleCallbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${pathname}?startReview=1`
      : undefined;

  return (
    <div
      className="rounded-xl border p-5"
      style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
    >
      {justSubmitted ? (
        <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2 text-sm">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" style={{ color: brand.success }} />
          <div>
            <p className="font-medium text-[var(--ks-text)]">{t("gate.thanks")}</p>
            <p className="mt-0.5 text-xs text-[var(--ks-text-muted)]">
              {t("gate.thanksHint")}
            </p>
          </div>
        </div>
          <ReferralPanel withProof={justSubmitted.withProof} />
        </div>
      ) : (
        <>
          <p className="text-sm font-semibold text-[var(--ks-text)]">
            {isHousing ? t("gate.stayed") : t("gate.dealt")}
          </p>
          <p className="mt-1 text-xs text-[var(--ks-text-muted)]">
            {user
              ? t("gate.signedInAs", { name: user.displayName })
              : t("gate.guestHint")}
          </p>
          <button
            type="button"
            onClick={handleWriteReviewClick}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-slate-950"
            style={{ background: brandGradient }}
          >
            <PenLine size={15} />
            {t("gate.write")}
          </button>
        </>
      )}

      <SignInModal
        isOpen={signInOpen}
        onClose={() => setSignInOpen(false)}
        reason={claimPoints ? t("signin.claimPoints", { n: claimPoints, welcome: welcomePoints }) : t("gate.signInReason")}
        googleCallbackUrl={googleCallbackUrl}
        onSignedIn={() => setSignInOpen(false)}
      />

      <ReviewSubmissionModal
        propertyId={propertyId}
        propertyName={propertyName}
        categoryId={categoryId}
        relationships={relationships}
        isHousing={isHousing}
        welcomePoints={welcomePoints}
        isOpen={reviewOpen}
        signedIn={!!user}
        onNeedSignIn={(points) => {
          setClaimPoints(points);
          setSignInOpen(true);
        }}
        onClose={() => setReviewOpen(false)}
        onSubmitted={(_id, withProof) => {
          setReviewOpen(false);
          setJustSubmitted({ withProof });
        }}
      />
    </div>
  );
}
