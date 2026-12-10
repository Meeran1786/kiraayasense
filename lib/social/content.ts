import "server-only";
import { prisma } from "@/lib/prisma";
import { getPropertyById } from "@/lib/db/properties";
import { GUIDES } from "@/lib/guides";
import { SITE_URL } from "@/lib/site";

/**
 * What the daily social post says. Everything comes from the live site
 * (approved reviews, guides, listing counts), never made up. The same
 * content drives the post text and its square picture (/social-card).
 */
export type Ref = { kind: "review"; id: string } | { kind: "tip"; n: number } | { kind: "cta"; n: number };

export interface Content {
  ref: Ref;
  /** Big line on the picture. */
  headline: string;
  /** Smaller line under it. */
  subline: string;
  /** Quote or tip shown on the picture (Latin script only: the card font has no Indic glyphs). */
  body: string;
  /** Post text without the link. */
  text: string;
  /** Absolute URL the post links to. */
  url: string;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
const latin = (s: string) => !/[^\u0000-ɏ -⁯₹]/.test(s);

const TIPS = GUIDES.flatMap((g) => g.sections.flatMap((s) => (s.bullets ?? []).map((b) => ({ guide: g, tip: b }))));

async function listingCount() {
  return prisma.property.count({ where: { status: "APPROVED" } });
}

const CTAS: ((count: number) => Omit<Content, "ref" | "body"> & { body?: string })[] = [
  () => ({
    headline: "Lived in a PG, hostel or flat?",
    subline: "Rate it in 3 minutes",
    text: "Lived in a PG, hostel or flat? Rate it on KiraayaSense in 3 minutes so the next tenant knows what to expect. Owners can reply, but they can never delete a review.",
    url: `${SITE_URL}/search?category=housing`,
  }),
  () => ({
    headline: "Hospital bill didn't add up?",
    subline: "Rate the hospital for the next family",
    text: "Had a hospital stay where the bill or the care didn't match what you were told? Rate the hospital on KiraayaSense so the next family knows what to expect.",
    url: `${SITE_URL}/search?category=healthcare-hospital`,
  }),
  (count) => ({
    headline: `${count.toLocaleString("en-IN")} businesses listed`,
    subline: "PGs, hospitals, schools, employers and more",
    text: `${count.toLocaleString("en-IN")} businesses across India are listed on KiraayaSense: PGs, flats, hospitals, schools, colleges, employers and local shops. Find one you know and rate it honestly.`,
    url: `${SITE_URL}/search`,
  }),
  () => ({
    headline: "Know your IT company before you join",
    subline: "Employees rate employers on KiraayaSense",
    text: "Joining an IT company? Read what employees say about pay, work hours and management, or rate a place you've worked. Free on KiraayaSense.",
    url: `${SITE_URL}/search?category=it-ites`,
  }),
];

export async function buildContent(ref: Ref): Promise<Content | null> {
  if (ref.kind === "review") {
    const review = await prisma.review.findFirst({ where: { id: ref.id, status: "APPROVED" }, select: { propertyId: true } });
    if (!review) return null;
    const p = await getPropertyById(review.propertyId);
    const r = p?.reviews.find((x) => x.id === ref.id);
    if (!p || !r || r.overall === null) return null;
    const place = [p.locality, p.district].filter(Boolean).join(", ");
    const reason = r.reasons.find((x) => latin(x.text)) ?? null;
    const quote = reason ? clip(reason.label ? `${reason.label}: ${reason.text}` : reason.text, 150) : "";
    const verified = r.proofVerified ? " (verified with a payment proof)" : "";
    return {
      ref,
      headline: `${r.overall.toFixed(1)}/5 · ${clip(p.name, 40)}`,
      subline: `${p.categoryName} · ${clip(place, 50)}`,
      body: quote,
      text: `New review${verified}: ${p.name}, ${place} rated ${r.overall.toFixed(1)}/5.${quote ? `\n\n"${quote}"` : ""}\n\nRead it in full on KiraayaSense.`,
      url: `${SITE_URL}/property/${p.id}`,
    };
  }
  if (ref.kind === "tip") {
    const t = TIPS[((ref.n % TIPS.length) + TIPS.length) % TIPS.length];
    if (!t) return null;
    return {
      ref,
      headline: clip(t.guide.title, 60),
      subline: "Quick tip",
      body: clip(t.tip, 160),
      text: `${t.tip}\n\nMore in our free guide: ${t.guide.title}.`,
      url: `${SITE_URL}/guides/${t.guide.slug}`,
    };
  }
  const make = CTAS[((ref.n % CTAS.length) + CTAS.length) % CTAS.length];
  const c = make(await listingCount());
  return { ref, body: c.body ?? "", ...c };
}

/** Picks today's post: a new review when there is one, else a tip or an invitation to review. */
export async function pickToday(now = new Date(), alreadyPosted: Set<string>): Promise<Content | null> {
  const day = Math.floor((now.getTime() + 5.5 * 3600_000) / 86_400_000); // IST day number
  const dow = new Date(day * 86_400_000).getUTCDay(); // 0 = Sunday
  // Tue, Thu, Sat are tip/invite days; the rest prefer a fresh review.
  if (![2, 4, 6].includes(dow)) {
    const recent = await prisma.review.findMany({
      where: { status: "APPROVED", moderatedAt: { gte: new Date(now.getTime() - 60 * 86_400_000) } },
      orderBy: { moderatedAt: "desc" },
      select: { id: true },
      take: 20,
    });
    for (const r of recent) {
      if (alreadyPosted.has(r.id)) continue;
      const c = await buildContent({ kind: "review", id: r.id });
      if (c) return c;
    }
  }
  return dow === 6 || day % 3 === 0 ? buildContent({ kind: "cta", n: day }) : buildContent({ kind: "tip", n: day });
}

export const imageFor = (ref: Ref) =>
  ref.kind === "review" ? `${SITE_URL}/social-card/review/${ref.id}` : `${SITE_URL}/social-card/${ref.kind}/${ref.n}`;
