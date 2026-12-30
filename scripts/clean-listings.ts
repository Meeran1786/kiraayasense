/**
 * Cleans up listing data. Run it any time; a clean database changes nothing.
 *
 *   npm run clean:listings                    preview only, changes nothing
 *   npm run clean:listings -- --apply         make the changes (saves an undo file first)
 *   npm run clean:listings -- --undo <file>   put back what that run changed
 *
 * What it does:
 *  1. Hides listings whose name is blank or a placeholder (#Na, N/A, null...)
 *     by setting them to UNPUBLISHED. Nothing is deleted, so an admin can
 *     still give one its real name and publish it again. Claimed listings are
 *     only reported, because hiding one would lock its owner out.
 *  2. Rewrites old or misspelt city and state names (Bangalore, Mysore,
 *     Orissa) to the ones the site uses, on listings and localities.
 *  3. Moves a locality name out of the city field (city "Koramangala"), but
 *     only when that locality is on file under one city and the listing's
 *     pincode belongs to the same city. Anything less certain is reported.
 */
import { writeFileSync, readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { PLACEHOLDER_NAMES, isValidBusinessName } from "../lib/businessName";
import { cityForDistrict } from "../lib/cities";
import { REGIONS } from "../lib/import/regions";

const prisma = new PrismaClient();
const HIDE_REASON = "Clean-up: the listing has no real business name";
const CHUNK = 1000;

type Fields = Record<string, string | null>;
interface Change {
  table: "property" | "locality";
  id: string;
  before: Fields;
  after: Fields;
  why: string;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/ district$/, "");

const STATES = new Map<string, string>(REGIONS.map((r) => [norm(r.state), r.state]));
for (const [from, to] of [
  ["nct of delhi", "Delhi"],
  ["national capital territory of delhi", "Delhi"],
  ["orissa", "Odisha"],
  ["pondicherry", "Puducherry"],
  ["uttaranchal", "Uttarakhand"],
]) {
  STATES.set(from, to);
}

/**
 * Other names for the same district, never a neighbouring one: Mumbai
 * Suburban and South Delhi are districts of their own, so they stay (the site
 * already groups them under Mumbai and Delhi).
 */
const SAME_DISTRICT: [state: string, to: string, from: string[]][] = [
  ["Karnataka", "Bengaluru Urban", ["bengaluru", "bangalore", "bangalore urban"]],
  ["Karnataka", "Bengaluru Rural", ["bengaluru rural", "bangalore rural"]],
  ["Karnataka", "Mysuru", ["mysore"]],
  ["Karnataka", "Belagavi", ["belgaum"]],
  ["Karnataka", "Dakshina Kannada", ["mangalore", "mangaluru"]],
  ["Maharashtra", "Mumbai", ["bombay"]],
  ["Maharashtra", "Chhatrapati Sambhajinagar", ["aurangabad"]],
  ["Delhi", "New Delhi", ["delhi"]],
  ["Uttar Pradesh", "Gautam Buddha Nagar", ["gautam buddha nagar", "gautam budh nagar", "gautam budha nagar", "noida"]],
  ["Uttar Pradesh", "Prayagraj", ["allahabad"]],
  ["Uttar Pradesh", "Kanpur Nagar", ["kanpur"]],
  ["Haryana", "Gurugram", ["gurugram", "gurgaon"]],
  ["Telangana", "Rangareddy", ["rangareddy", "ranga reddy"]],
  ["Telangana", "Medchal-Malkajgiri", ["medchal-malkajgiri", "medchal malkajgiri"]],
  ["Tamil Nadu", "Chennai", ["madras"]],
  ["West Bengal", "Kolkata", ["calcutta"]],
  ["Kerala", "Ernakulam", ["kochi", "cochin"]],
  ["Andhra Pradesh", "NTR", ["vijayawada"]],
  ["Assam", "Kamrup Metropolitan", ["kamrup metro", "guwahati"]],
  ["Odisha", "Khordha", ["khurda", "bhubaneswar"]],
  ["Puducherry", "Puducherry", ["pondicherry"]],
];
const DISTRICTS = new Map<string, string>(REGIONS.map((r) => [`${norm(r.district)}|${r.state}`, r.district]));
for (const [state, to, from] of SAME_DISTRICT) for (const f of from) DISTRICTS.set(`${f}|${state}`, to);

const cleanState = (s: string) => STATES.get(norm(s)) ?? s.trim().replace(/\s+/g, " ");
const cleanDistrict = (d: string, state: string) => DISTRICTS.get(`${norm(d)}|${state}`) ?? d.trim().replace(/\s+/g, " ");

function diff(before: Fields, after: Fields): Fields | null {
  const changed = Object.entries(after).filter(([k, v]) => before[k] !== v);
  return changed.length ? Object.fromEntries(changed) : null;
}

async function plan() {
  const changes: Change[] = [];
  const reports: string[] = [];

  // 1. Names
  const suspects = await prisma.$queryRaw<{ id: string; name: string; status: string; rejectionReason: string | null; claimed: boolean; district: string }[]>`
    SELECT id, name, status::text AS status, "rejectionReason", ("claimedByUserId" IS NOT NULL) AS claimed, district
    FROM properties
    WHERE status IN ('APPROVED', 'PENDING_VERIFICATION')
      AND (lower(btrim(name)) = ANY(${PLACEHOLDER_NAMES}) OR length(regexp_replace(name, '[[:space:][:punct:]]', '', 'g')) < 2)`;
  for (const p of suspects) {
    if (isValidBusinessName(p.name)) continue;
    if (p.claimed) {
      reports.push(`claimed listing with no real name, please rename it: "${p.name}" in ${p.district} (/admin/properties, id ${p.id})`);
      continue;
    }
    changes.push({
      table: "property",
      id: p.id,
      before: { status: p.status, rejectionReason: p.rejectionReason },
      after: { status: "UNPUBLISHED", rejectionReason: HIDE_REASON },
      why: `hide "${p.name}"`,
    });
  }

  // 2 and 3. Cities. Localities first: listings are matched against them.
  const localities = await prisma.locality.findMany({ select: { id: true, name: true, district: true, state: true, pincode: true } });
  const key = (l: { name: string; district: string; pincode: string }) => `${l.name}|${l.district}|${l.pincode}`;
  const taken = new Set(localities.map(key));
  const byName = new Map<string, Set<string>>(); // "koramangala|Karnataka" -> its cities
  for (const l of localities) {
    const state = cleanState(l.state);
    const district = cleanDistrict(l.district, state);
    if (cityForDistrict(district, state)) {
      const k = `${norm(l.name)}|${state}`;
      byName.set(k, (byName.get(k) ?? new Set()).add(district));
    }
    const after = diff({ district: l.district, state: l.state }, { district, state });
    if (!after) continue;
    const next = key({ ...l, district });
    if (after.district && taken.has(next)) {
      reports.push(`locality "${l.name}" exists under both "${l.district}" and "${district}"; left as it is`);
      continue;
    }
    taken.add(next);
    changes.push({
      table: "locality",
      id: l.id,
      before: Object.fromEntries(Object.keys(after).map((k) => [k, l[k as "district" | "state"]])),
      after,
      why: `locality: ${l.district}, ${l.state} -> ${district}, ${state}`,
    });
  }

  const pairs = await prisma.property.groupBy({ by: ["district", "state"], _count: { _all: true } });
  for (const g of pairs) {
    const state = cleanState(g.state);
    const district = cleanDistrict(g.district, state);
    const homes = byName.get(`${norm(g.district)}|${state}`);
    const isLocality = !cityForDistrict(district, state) && !!homes;
    const after = diff({ district: g.district, state: g.state }, { district, state });
    if (!after && !isLocality) continue;

    const rows = await prisma.property.findMany({ where: { district: g.district, state: g.state }, select: { id: true, pincode: true } });
    let unsure = 0;
    for (const p of rows) {
      let fix = after;
      let to = district;
      if (isLocality) {
        const home = homes.size === 1 ? [...homes][0] : null;
        const region = REGIONS.find((r) => r.state === state && r.district === home);
        if (home && region?.pincodePrefixes.some((x) => p.pincode.startsWith(x))) {
          to = home;
          fix = diff({ district: g.district, state: g.state }, { district: home, state });
        } else unsure++;
      }
      if (!fix) continue;
      changes.push({
        table: "property",
        id: p.id,
        before: Object.fromEntries(Object.keys(fix).map((k) => [k, k === "district" ? g.district : g.state])),
        after: fix,
        why: `listing: ${g.district}, ${g.state} -> ${to}, ${state}`,
      });
    }
    if (unsure) reports.push(`city "${g.district}" (${g.state}) looks like a locality on ${unsure} listing(s); check by hand`);
  }
  return { changes, reports };
}

/** Writes `set` to rows that still hold `expect`, so later edits are never overwritten. */
async function write(rows: { table: Change["table"]; id: string; expect: Fields; set: Fields }[]) {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = JSON.stringify([r.table, r.expect, r.set]);
    const list = groups.get(k);
    if (list) list.push(r);
    else groups.set(k, [r]);
  }
  let done = 0;
  for (const list of groups.values()) {
    for (let i = 0; i < list.length; i += CHUNK) {
      const { table, expect, set } = list[i];
      const args = { where: { id: { in: list.slice(i, i + CHUNK).map((r) => r.id) }, ...expect }, data: set } as never;
      const res = table === "property" ? await prisma.property.updateMany(args) : await prisma.locality.updateMany(args);
      done += res.count;
    }
  }
  return done;
}

async function main() {
  const args = process.argv.slice(2);
  const bad = args.find((a, i) => a.startsWith("--") ? !["--apply", "--undo"].includes(a) : args[i - 1] !== "--undo");
  const undoAt = args.indexOf("--undo");
  if (bad || (undoAt >= 0 && (!args[undoAt + 1] || args.includes("--apply")))) {
    throw new Error("Usage: npm run clean:listings [-- --apply | -- --undo <file>]");
  }

  if (undoAt >= 0) {
    const saved: Change[] = JSON.parse(readFileSync(args[undoAt + 1], "utf8"));
    const done = await write(saved.map((c) => ({ table: c.table, id: c.id, expect: c.after, set: c.before })));
    console.log(`Put back ${done} of ${saved.length} rows. Rows edited since then were left alone.`);
    return;
  }

  const { changes, reports } = await plan();
  const counts = new Map<string, number>();
  for (const c of changes) counts.set(c.why, (counts.get(c.why) ?? 0) + 1);
  const lines = [...counts].sort((a, b) => b[1] - a[1]);
  for (const [why, n] of lines.slice(0, 60)) console.log(`${String(n).padStart(7)}  ${why}`);
  if (lines.length > 60) console.log(`         ...and ${lines.length - 60} more kinds of change`);
  if (reports.length) {
    console.log(`\nNot changed, needs a person (${reports.length}):`);
    for (const r of reports.slice(0, 40)) console.log(`  - ${r}`);
    if (reports.length > 40) console.log(`  ...and ${reports.length - 40} more`);
  }

  if (!changes.length) return console.log("\nNothing to clean up.");
  if (!args.includes("--apply")) return console.log(`\nPreview only: ${changes.length} rows would change. Add -- --apply to do it.`);

  const file = `clean-listings-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify(changes));
  const done = await write(changes.map((c) => ({ table: c.table, id: c.id, expect: c.before, set: c.after })));
  console.log(`\nChanged ${done} of ${changes.length} rows.\nTo undo: npm run clean:listings -- --undo ${file}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
