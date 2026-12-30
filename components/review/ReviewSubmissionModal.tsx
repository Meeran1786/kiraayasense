"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, Coins, Loader2, Star, X } from "lucide-react";
import { ProofPicker, type ProofEntry } from "./ProofPicker";
import {
  MAX_COMMENT_LENGTH,
  MIN_COMMENT_LENGTH,
  detailQuestions,
  MAX_RENT,
  MIN_RENT,
  rentQuestion,
  type QuestionSetDTO,
} from "@/lib/reviewValidation";
import { RELATIONSHIP_LABELS, type RelationshipKey } from "@/lib/relationships";
import { ReferralPanel } from "@/components/rewards/ReferralPanel";
import { uploadFile } from "@/lib/uploadClient";
import { clearDraft, loadDraft, loadDraftProofs, saveDraft, saveDraftProofs, type DraftProof } from "@/lib/reviewDraft";
import { useT } from "@/lib/i18n/client";
import { brand, brandGradient } from "@/lib/brand";

/**
 * The short review (Dec 2026). Step 1: overall stars, one comment and an
 * optional proof. Step 2, offered right after posting and skippable: four
 * star taps from the business's own question set (taste and hygiene for a
 * restaurant, deposit refund and safety for a PG…), a "does well" and a
 * "to fix" line, photos, and how the reviewer knows the business. Step 3 is
 * the share & earn screen, reached whether step 2 was filled in or skipped.
 */

interface ReviewSubmissionModalProps {
  propertyId: string;
  propertyName: string;
  categoryId: string;
  relationships: RelationshipKey[];
  isHousing: boolean;
  welcomePoints: number;
  isOpen: boolean;
  /** Signed-out visitors can fill the form in; "Post" then saves it and asks for sign-in. */
  signedIn: boolean;
  /** `points` is what this review will earn once approved, for the sign-in box. */
  onNeedSignIn: (points: number) => void;
  onClose: () => void;
  onSubmitted: (reviewId: string, withProof: boolean) => void;
}

const STAR_WORDS = ["", "Very bad", "Poor", "Okay", "Good", "Excellent"];
const POINTS_VERIFIED = 10;
const POINTS_UNVERIFIED = 3;
const POINTS_DETAILS = 5;

export function ReviewSubmissionModal({
  propertyId,
  propertyName,
  categoryId,
  relationships,
  isHousing,
  welcomePoints,
  isOpen,
  signedIn,
  onNeedSignIn,
  onClose,
  onSubmitted,
}: ReviewSubmissionModalProps) {
  const t = useT();
  const [stage, setStage] = useState<"short" | "details" | "share">("short");
  const [overall, setOverall] = useState(0);
  const [comment, setComment] = useState("");
  const [proofs, setProofs] = useState<ProofEntry[]>([]);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [queued, setQueued] = useState<DraftProof[]>([]);
  const [restoredProofs, setRestoredProofs] = useState<DraftProof[] | undefined>(undefined);
  const [restoredDraft, setRestoredDraft] = useState(false);
  const loaded = useRef(false);

  // Bring back a draft saved on this device (e.g. before the Google sign-in trip).
  useEffect(() => {
    if (!isOpen || loaded.current) return;
    loaded.current = true;
    const d = loadDraft(propertyId);
    if (d) {
      setOverall(d.overall);
      setComment(d.comment);
      setIsAnonymous(d.isAnonymous);
      setRestoredDraft(true);
    }
    void loadDraftProofs(propertyId).then((p) => p.length && setRestoredProofs(p));
  }, [isOpen, propertyId]);

  // Keep the draft as they type, so a closed tab or a lost connection costs nothing.
  useEffect(() => {
    if (!loaded.current || stage !== "short") return;
    saveDraft(propertyId, { overall, comment, isAnonymous });
  }, [overall, comment, isAnonymous, propertyId, stage]);

  if (!isOpen) return null;

  const trimmed = comment.trim().length;
  const longEnough = trimmed >= MIN_COMMENT_LENGTH;
  const hasProof = proofs.length + queued.length > 0;
  const ready = overall > 0 && trimmed >= MIN_COMMENT_LENGTH && trimmed <= MAX_COMMENT_LENGTH;

  const post = async () => {
    if (!ready || busy) return;
    if (!signedIn) {
      // Save everything on the device, then sign in; the form reopens with it.
      saveDraft(propertyId, { overall, comment, isAnonymous });
      await saveDraftProofs(propertyId, queued).catch(() => undefined);
      onNeedSignIn(hasProof ? POINTS_VERIFIED : POINTS_UNVERIFIED);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, overall, comment, isAnonymous, proofStorageKeys: proofs }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Could not post your review");
      setReviewId(body.id);
      clearDraft(propertyId);
      setStage("details");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const finish = () => {
    if (reviewId) onSubmitted(reviewId, proofs.length > 0);
    else onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby={stage === "share" ? "review-sent-title" : "review-modal-title"}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={stage === "short" ? onClose : finish} />
      <div className="relative flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl" style={{ background: brand.navy }}>
        {stage === "short" ? (
          <>
            <Header label="Write a review" title={propertyName} onClose={onClose} />
            <div className="flex-1 overflow-y-auto px-5 pb-4">
              {restoredDraft && (
                <p className="mb-3 rounded-lg px-3 py-2 text-xs font-medium" style={{ background: "var(--ks-bg-elevated-2)", color: "var(--ks-text-muted)" }}>
                  {t("draft.restored")}
                </p>
              )}
              <section
                className="flex flex-col items-center gap-1 rounded-2xl border px-3 py-4"
                style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}
              >
                <h3 className="text-base font-semibold text-[var(--ks-text)]">How was it overall?</h3>
                <StarPicker value={overall} onChange={setOverall} size={40} label="Overall rating" />
                <p className="h-5 text-sm font-semibold" style={{ color: brand.coral }}>
                  {STAR_WORDS[overall]}
                </p>
              </section>

              <section className="mt-5 flex flex-col gap-2">
                <label htmlFor="review-comment" className="text-base font-semibold text-[var(--ks-text)]">
                  Tell others what happened
                </label>
                <textarea
                  id="review-comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                  maxLength={MAX_COMMENT_LENGTH}
                  dir="auto"
                  placeholder={
                    isHousing
                      ? "e.g. Clean rooms and good food, but the deposit refund took 2 months."
                      : "e.g. Friendly staff and fair prices, but we waited 40 minutes."
                  }
                  className="rounded-xl border bg-[var(--ks-bg-input)] px-3.5 py-3 text-base leading-relaxed text-[var(--ks-text)] outline-none focus:border-[var(--ks-magenta)]"
                  style={{ borderColor: "var(--ks-border-strong)" }}
                />
                <div className="flex justify-between text-xs text-[var(--ks-text-muted)]">
                  <span>One or two lines is enough</span>
                  <span aria-live="polite" style={{ color: longEnough ? brand.success : undefined, fontWeight: 600 }}>
                    {longEnough ? t("review.minMet") : t("review.chars", { n: trimmed, min: MIN_COMMENT_LENGTH })}
                  </span>
                </div>
              </section>

              <section className="mt-5 flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-[var(--ks-text)]">
                    Add proof <span className="font-normal text-[var(--ks-text-muted)]">(optional)</span>
                  </h3>
                  <span className="text-xs font-semibold" style={{ color: brand.success }}>
                    Makes it Verified
                  </span>
                </div>
                <ProofPicker
                  defaultProofType={isHousing ? "UPI_TRANSACTION" : "INVOICE_RECEIPT"}
                  onChange={setProofs}
                  canUpload={signedIn}
                  initialFiles={restoredProofs}
                  onQueuedChange={setQueued}
                />
              </section>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <PointsTile active={hasProof} tone="success" points={POINTS_VERIFIED} label="With proof (Verified)" />
                <PointsTile active={!hasProof} tone="muted" points={POINTS_UNVERIFIED} label="Without proof" />
              </div>

              {!signedIn && (
                <div className="mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background: "color-mix(in oklch, var(--ks-coral) 10%, transparent)" }}>
                  <Coins size={16} className="mt-0.5 shrink-0" style={{ color: brand.coral }} />
                  <p className="text-[var(--ks-text)]">
                    <span className="font-semibold">
                      {hasProof ? t("earn.verified", { n: POINTS_VERIFIED }) : t("earn.plain", { n: POINTS_UNVERIFIED, up: POINTS_VERIFIED })}
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--ks-text-muted)]">{t("earn.claim", { n: welcomePoints })}</span>
                  </p>
                </div>
              )}

              <label className="mt-4 flex min-h-[44px] items-start gap-2.5 text-sm text-[var(--ks-text-muted)]">
                <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="mt-1 h-4 w-4" />
                <span>
                  Post without my name
                  <span className="block text-xs text-[var(--ks-text-faint)]">It won&apos;t appear on your public profile either.</span>
                </span>
              </label>

              {error && (
                <p className="mt-2 text-sm" style={{ color: brand.danger }}>
                  {error}
                </p>
              )}
            </div>
            <Footer>
              <button
                type="button"
                onClick={post}
                disabled={!ready || busy}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl text-base font-bold text-slate-950 transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                style={{ background: brandGradient }}
              >
                {busy && <Loader2 size={16} className="animate-spin" />}
                {busy ? "Posting…" : signedIn ? "Post review" : t("draft.signInToPost")}
              </button>
              <p className="mt-2 text-center text-xs text-[var(--ks-text-faint)]">
                {overall === 0
                  ? "Tap a star to start."
                  : trimmed < MIN_COMMENT_LENGTH
                    ? `Write ${MIN_COMMENT_LENGTH - trimmed} more character${MIN_COMMENT_LENGTH - trimmed === 1 ? "" : "s"}.`
                    : signedIn
                      ? "Reviews go live after a quick check by our team."
                      : t("draft.savedHint")}
              </p>
            </Footer>
          </>
        ) : stage === "share" ? (
          <>
            <SentBanner title={t("refer.sentTitle")} withProof={proofs.length > 0} onClose={finish} />
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <ReferralPanel withProof={proofs.length > 0} />
            </div>
            <Footer>
              <button type="button" onClick={finish} className="min-h-[44px] w-full text-sm font-semibold text-[var(--ks-text-muted)]">
                {t("refer.done")}
              </button>
            </Footer>
          </>
        ) : (
          <DetailsStep
            reviewId={reviewId!}
            categoryId={categoryId}
            relationships={relationships}
            verifiedPending={proofs.length > 0}
            isHousing={isHousing}
            onDone={() => setStage("share")}
            onClose={finish}
          />
        )}
      </div>
    </div>
  );
}

function DetailsStep({
  reviewId,
  categoryId,
  relationships,
  verifiedPending,
  isHousing,
  onDone,
  onClose,
}: {
  reviewId: string;
  categoryId: string;
  relationships: RelationshipKey[];
  verifiedPending: boolean;
  isHousing: boolean;
  /** Saved or skipped: on to the share screen. */
  onDone: () => void;
  onClose: () => void;
}) {
  const [relationship, setRelationship] = useState<RelationshipKey | null>(null);
  const [set, setSet] = useState<QuestionSetDTO | null>(null);
  const [loadError, setLoadError] = useState(false);
  // Ratings by question key, so they survive a switch to another relationship's set.
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [rent, setRent] = useState("");
  const [good, setGood] = useState("");
  const [fix, setFix] = useState("");
  const [photos, setPhotos] = useState<{ id: string; name: string; key?: string; failed?: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const setRelationshipFor = relationship ?? relationships[0];
  useEffect(() => {
    if (!setRelationshipFor) return;
    let cancelled = false;
    setLoadError(false);
    fetch(`/api/question-sets?categoryId=${categoryId}&relationship=${setRelationshipFor}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((body) => !cancelled && setSet(body.questionSet as QuestionSetDTO))
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [categoryId, setRelationshipFor]);

  const questions = useMemo(() => (set ? detailQuestions(set) : []), [set]);
  const uploading = photos.some((p) => !p.key && !p.failed);
  const rentQ = isHousing && set ? rentQuestion(set) : undefined;
  const rentValue = Number(rent);
  const rentOk = !rent || (rentValue >= MIN_RENT && rentValue <= MAX_RENT);
  const answers = [
    ...questions.filter((q) => ratings[q.key]).map((q) => ({ questionId: q.id, value: ratings[q.key] })),
    ...(rentQ && rent && rentOk ? [{ questionId: rentQ.id, value: rentValue }] : []),
  ];
  const hasSomething = answers.length > 0 || good.trim() || fix.trim() || relationship || photos.some((p) => p.key);

  const addPhotos = async (files: File[]) => {
    const fresh = files.slice(0, 10 - photos.length).map((f) => ({ id: `${Date.now()}-${f.name}-${Math.random()}`, name: f.name, file: f }));
    setPhotos((prev) => [...prev, ...fresh.map(({ id, name }) => ({ id, name }))]);
    for (const f of fresh) {
      try {
        const key = await uploadFile(f.file, "REVIEW_MEDIA");
        setPhotos((prev) => prev.map((p) => (p.id === f.id ? { ...p, key } : p)));
      } catch {
        setPhotos((prev) => prev.map((p) => (p.id === f.id ? { ...p, failed: true } : p)));
      }
    }
  };

  const save = async () => {
    if (!set || !hasSomething || !rentOk || busy || uploading) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/reviews/${reviewId}/details`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          relationship,
          questionSetId: set.id,
          answers,
          good: good.trim() || undefined,
          fix: fix.trim() || undefined,
          mediaStorageKeys: photos.filter((p) => p.key).map((p) => p.key),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error?.message ?? "Could not save the details");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <>
      <SentBanner title="Thanks! Your review is sent" withProof={verifiedPending} onClose={onClose} />

      <div className="flex-1 overflow-y-auto px-5 pb-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="review-modal-title" className="text-xl font-bold text-[var(--ks-text)]">
            Add a few quick details?
          </h2>
          <span className="shrink-0 rounded-full px-3 py-1 text-sm font-bold text-slate-950" style={{ background: brandGradient }}>
            +{POINTS_DETAILS} points
          </span>
        </div>
        <p className="mt-1 text-sm text-[var(--ks-text-muted)]">A few taps. Skip any you&apos;re unsure about.</p>

        <div className="mt-4 rounded-2xl border px-4 py-1" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-elevated)" }}>
          {!set && !loadError && (
            <p className="flex items-center gap-2 py-4 text-sm text-[var(--ks-text-muted)]">
              <Loader2 size={14} className="animate-spin" /> Loading…
            </p>
          )}
          {loadError && <p className="py-4 text-sm text-[var(--ks-text-muted)]">Couldn&apos;t load the questions. You can still add the lines below.</p>}
          {questions.map((q, i) => (
            <div
              key={q.id}
              className="flex min-h-[56px] items-center justify-between gap-2"
              style={{ borderTop: i ? "1px solid var(--ks-border-soft)" : undefined }}
            >
              <span className="text-sm font-medium text-[var(--ks-text)]">{q.label}</span>
              <StarPicker
                value={ratings[q.key] ?? 0}
                onChange={(v) => setRatings((prev) => ({ ...prev, [q.key]: prev[q.key] === v ? 0 : v }))}
                size={24}
                label={q.label}
              />
            </div>
          ))}
        </div>

        {rentQ && (
          <div className="mt-4 flex flex-col gap-1.5">
            <label htmlFor="detail-rent" className="text-sm font-semibold text-[var(--ks-text)]">
              Monthly rent <span className="font-normal text-[var(--ks-text-muted)]">(optional)</span>
            </label>
            <div className="flex min-h-[46px] items-center gap-1.5 rounded-xl border bg-[var(--ks-bg-input)] px-3.5 focus-within:border-[var(--ks-magenta)]" style={{ borderColor: "var(--ks-border-strong)" }}>
              <span className="text-base text-[var(--ks-text-muted)]">₹</span>
              <input
                id="detail-rent"
                inputMode="numeric"
                value={rent}
                onChange={(e) => setRent(e.target.value.replace(/\D/g, "").slice(0, 7))}
                aria-describedby="detail-rent-hint"
                aria-invalid={!rentOk}
                placeholder="e.g. 9000"
                className="w-full bg-transparent text-base text-[var(--ks-text)] outline-none"
              />
            </div>
            <p id="detail-rent-hint" className="text-xs" style={{ color: rentOk ? "var(--ks-text-faint)" : brand.danger }}>
              {rentOk
                ? "Your amount is never shown. We show a rounded range once 3 reviewers have shared theirs."
                : `Enter an amount between ₹${MIN_RENT} and ₹${MAX_RENT.toLocaleString("en-IN")}.`}
            </p>
          </div>
        )}

        <Line id="good" label="One thing they do well" value={good} onChange={setGood} placeholder={isHousing ? "e.g. Safe area, warden at night" : "e.g. Fresh food, big portions"} />
        <Line id="fix" label="One thing to fix" value={fix} onChange={setFix} placeholder={isHousing ? "e.g. Deposit refund took 6 weeks" : "e.g. Long wait on weekends"} />

        <div className="mt-4 flex flex-col gap-2">
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addPhotos(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            className="flex min-h-[44px] items-center gap-2 self-start rounded-full border px-4 text-sm font-medium text-[var(--ks-text)]"
            style={{ borderColor: "var(--ks-border-strong)" }}
          >
            <Camera size={16} /> Add photos <span className="text-[var(--ks-text-faint)]">(optional)</span>
          </button>
          {photos.length > 0 && (
            <ul className="flex flex-wrap gap-2 text-xs text-[var(--ks-text-muted)]">
              {photos.map((p) => (
                <li key={p.id} className="flex items-center gap-1 rounded-md border px-2 py-1" style={{ borderColor: "var(--ks-border)" }}>
                  {!p.key && !p.failed && <Loader2 size={12} className="animate-spin" />}
                  {p.key && <CheckCircle2 size={12} style={{ color: brand.success }} />}
                  <span className="max-w-[140px] truncate">{p.failed ? `${p.name} failed` : p.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {relationships.length > 0 && (
          <div className="mt-5 flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-[var(--ks-text)]">
              How do you know them? <span className="font-normal text-[var(--ks-text-muted)]">(optional)</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {relationships.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRelationship(relationship === r ? null : r)}
                  className="min-h-[40px] rounded-full border px-3.5 text-sm font-medium transition-colors"
                  style={
                    relationship === r
                      ? { background: brand.white, color: "var(--ks-bg)", borderColor: brand.white }
                      : { borderColor: "var(--ks-border-strong)", color: "var(--ks-text-muted)" }
                  }
                >
                  {RELATIONSHIP_LABELS[r]}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 text-sm" style={{ color: brand.danger }}>
            {error}
          </p>
        )}
      </div>

      <Footer>
        <button
          type="button"
          onClick={save}
          disabled={!set || !hasSomething || !rentOk || busy || uploading}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl text-base font-bold text-slate-950 transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          style={{ background: brandGradient }}
        >
          {busy && <Loader2 size={16} className="animate-spin" />}
          Add details
        </button>
        <button type="button" onClick={onDone} className="mt-1 min-h-[44px] w-full text-sm font-semibold text-[var(--ks-text-muted)]">
          Maybe later
        </button>
      </Footer>
    </>
  );
}

function SentBanner({ title, withProof, onClose }: { title: string; withProof: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-3 px-5 py-4" style={{ background: "color-mix(in oklch, var(--ks-success) 14%, transparent)" }}>
      <CheckCircle2 size={28} className="shrink-0" style={{ color: brand.success }} />
      <div className="min-w-0 flex-1">
        <p id="review-sent-title" className="text-base font-bold text-[var(--ks-text)]">{title}</p>
        <p className="text-sm text-[var(--ks-text-muted)]">
          {withProof ? t("refer.sentVerified", { n: POINTS_VERIFIED }) : t("refer.sentPlain", { n: POINTS_UNVERIFIED })}
        </p>
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-[var(--ks-text-muted)] hover:bg-white/10">
        <X size={20} />
      </button>
    </div>
  );
}

function Header({ label, title, onClose }: { label: string; title: string; onClose: () => void }) {
  return (
    <div className="relative shrink-0 overflow-hidden px-5 pb-4 pt-5">
      <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full opacity-30 blur-2xl" style={{ background: brand.coral }} />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--ks-text-muted)]">{label}</p>
          <h2 id="review-modal-title" className="mt-0.5 text-xl font-bold text-[var(--ks-text)]">
            {title}
          </h2>
        </div>
        <button type="button" onClick={onClose} className="shrink-0 rounded-full p-2 text-[var(--ks-text-muted)] hover:bg-white/10" aria-label="Close">
          <X size={20} />
        </button>
      </div>
    </div>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="shrink-0 border-t px-5 py-3" style={{ borderColor: "var(--ks-border)", background: "var(--ks-bg-input)" }}>
      {children}
    </div>
  );
}

function StarPicker({ value, onChange, size, label }: { value: number; onChange: (v: number) => void; size: number; label: string }) {
  return (
    <div className="flex" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          onClick={() => onChange(n)}
          className="flex items-center justify-center"
          style={{ width: Math.max(size + 10, 36), height: Math.max(size + 10, 44) }}
        >
          <Star size={size} strokeWidth={1.5} style={{ color: n <= value ? brand.coral : "var(--ks-text-faint)", fill: n <= value ? brand.coral : "none" }} />
        </button>
      ))}
    </div>
  );
}

function PointsTile({ active, tone, points, label }: { active: boolean; tone: "success" | "muted"; points: number; label: string }) {
  const color = tone === "success" ? brand.success : "var(--ks-text-muted)";
  return (
    <div
      className="rounded-xl border px-3 py-2.5 transition-opacity"
      style={{
        borderColor: active ? color : "var(--ks-border)",
        background: tone === "success" ? "color-mix(in oklch, var(--ks-success) 12%, transparent)" : "var(--ks-bg-elevated-2)",
        opacity: active ? 1 : 0.65,
      }}
    >
      <p className="text-lg font-bold" style={{ color }}>
        {points} points
      </p>
      <p className="text-xs text-[var(--ks-text-muted)]">{label}</p>
    </div>
  );
}

function Line({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="mt-4 flex flex-col gap-1.5">
      <label htmlFor={`detail-${id}`} className="text-sm font-semibold text-[var(--ks-text)]">
        {label} <span className="font-normal text-[var(--ks-text-muted)]">(optional)</span>
      </label>
      <input
        id={`detail-${id}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={300}
        dir="auto"
        placeholder={placeholder}
        className="min-h-[46px] rounded-xl border bg-[var(--ks-bg-input)] px-3.5 text-base text-[var(--ks-text)] outline-none focus:border-[var(--ks-magenta)]"
        style={{ borderColor: "var(--ks-border-strong)" }}
      />
    </div>
  );
}
