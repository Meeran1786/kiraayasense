import "server-only";
import { hubCounts, resolveHub } from "@/lib/hubs";
import { hubHeading } from "@/lib/hubContent";
import { hubPath } from "@/lib/hubPaths";
import { INDEX_ALLOWLIST } from "@/lib/seoIndex";
import { SITE_URL } from "@/lib/site";

/** Text shared by /llms.txt and /llms-full.txt. */
export const VERIFICATION_STEPS = [
  "A reviewer signs in, rates the business and writes what happened.",
  "They can attach a bill, invoice, rent receipt or UPI payment screenshot. Only moderators see it; it is never published.",
  "A moderator reads every review before it is published, and checks the proof if there is one.",
  "A review whose proof is accepted is marked Verified and counts fully in the score. One without proof is marked Unverified and counts for less.",
  "Businesses can reply in public. They can't edit, delete or pay to hide a review.",
];

/** One line for each launch city's PG and housing page. */
export async function launchHubLines(): Promise<string[]> {
  const paths = INDEX_ALLOWLIST.cities.flatMap((city) => [hubPath({ top: "housing", type: "housing-pg", city }), hubPath({ top: "housing", city })]);
  const lines = await Promise.all(
    paths.map(async (path) => {
      const [top, ...rest] = path.slice(1).split("/");
      const hub = await resolveHub(top, rest.join("/"));
      if (!hub) return null;
      const { listings, reviewed } = await hubCounts(hub);
      return `- [${hubHeading(hub)}](${SITE_URL}${path}): ${listings.toLocaleString("en-IN")} listed, ${reviewed.toLocaleString("en-IN")} reviewed`;
    })
  );
  return lines.filter((l): l is string => l !== null);
}
