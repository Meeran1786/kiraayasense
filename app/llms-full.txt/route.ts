import { listReviewedFirst } from "@/lib/db/properties";
import { VALID_NAME_WHERE } from "@/lib/businessName";
import { GUIDES } from "@/lib/guides";
import { HOW_RATINGS_WORK, propertySummary } from "@/lib/geo";
import { launchHubLines, VERIFICATION_STEPS } from "@/lib/llms";
import { SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * /llms-full.txt: the content behind /llms.txt in one plain-text file. Every
 * reviewed business with its summary, and the guides in full.
 */
export const dynamic = "force-dynamic";

const MAX_BUSINESSES = 500;

export async function GET() {
  const [hubs, reviewed] = await Promise.all([launchHubLines(), listReviewedFirst({ status: "APPROVED", ...VALID_NAME_WHERE }, MAX_BUSINESSES, true)]);
  const lines = [
    `# ${SITE_NAME}: full text`,
    "",
    `> The short version is at ${SITE_URL}/llms.txt.`,
    "",
    "## How reviews are verified",
    "",
    ...VERIFICATION_STEPS.map((s, i) => `${i + 1}. ${s}`),
    "",
    HOW_RATINGS_WORK,
    "",
    "## PG and housing pages in the launch cities",
    "",
    ...hubs,
    "",
    "## Reviewed businesses",
    "",
    ...reviewed.flatMap((p) => [`### [${p.name}](${SITE_URL}/property/${p.id})`, "", propertySummary(p), ""]),
    "## Guides",
    "",
    ...GUIDES.flatMap((g) => [
      `### [${g.title}](${SITE_URL}/guides/${g.slug})`,
      "",
      g.summary,
      "",
      ...g.sections.flatMap((s) => [`#### ${s.heading}`, "", ...(s.paragraphs ?? []), ...(s.bullets ?? []).map((b) => `- ${b}`), ""]),
      ...g.faq.flatMap((f) => [`**${f.q}** ${f.a}`, ""]),
    ]),
  ];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
