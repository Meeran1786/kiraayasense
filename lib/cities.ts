import { REGIONS } from "@/lib/import/regions";

/**
 * Top-level cities, as opposed to localities and sectors (Nithari, Malakpet,
 * Dadar West, Sector 41). A listing stores its city as `district`; imports
 * use the district of their region in lib/import/regions.ts, while listings
 * people add by hand may use another official district name of the same
 * city, so those are listed as aliases here.
 */
export interface MajorCity {
  key: string;
  name: string;
  state: string;
}

/** Other district names that belong to a region's city (lower case). */
const DISTRICT_ALIASES: Record<string, string[]> = {
  delhi: [
    "delhi",
    "new delhi",
    "central delhi",
    "north delhi",
    "south delhi",
    "east delhi",
    "west delhi",
    "north east delhi",
    "north west delhi",
    "south east delhi",
    "south west delhi",
    "shahdara",
  ],
  mumbai: ["mumbai city", "mumbai suburban", "bombay"],
  bengaluru: ["bengaluru", "bangalore", "bangalore urban", "bengaluru rural", "bangalore rural"],
  hyderabad: ["rangareddy", "ranga reddy", "medchal-malkajgiri", "medchal malkajgiri"],
  kolkata: ["calcutta"],
  chennai: ["madras"],
  kanpur: ["kanpur"],
  kochi: ["kochi", "cochin"],
  vijayawada: ["krishna", "vijayawada"],
  guwahati: ["kamrup metro", "kamrup"],
  bhubaneswar: ["khurda", "bhubaneswar"],
  sambhajinagar: ["aurangabad"],
  mysuru: ["mysore"],
  mangaluru: ["mangalore"],
  belagavi: ["belgaum"],
  prayagraj: ["allahabad"],
  puducherry: ["pondicherry"],
};

/** Big cities next to a region's city, with their own districts (not in REGIONS). */
const EXTRA_CITIES: (MajorCity & { districts: string[] })[] = [
  { key: "noida", name: "Noida", state: "Uttar Pradesh", districts: ["gautam buddha nagar", "gautam budh nagar", "noida"] },
  { key: "ghaziabad", name: "Ghaziabad", state: "Uttar Pradesh", districts: ["ghaziabad"] },
  { key: "gurugram", name: "Gurugram", state: "Haryana", districts: ["gurugram", "gurgaon"] },
  { key: "faridabad", name: "Faridabad", state: "Haryana", districts: ["faridabad"] },
  { key: "thane", name: "Thane", state: "Maharashtra", districts: ["thane"] },
  { key: "navi-mumbai", name: "Navi Mumbai", state: "Maharashtra", districts: ["navi mumbai"] },
];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+district$/, "").replace(/\s+/g, " ");

/** Older or longer spellings of state names seen in addresses. */
const STATE_ALIASES: Record<string, string> = {
  "nct of delhi": "delhi",
  "national capital territory of delhi": "delhi",
  orissa: "odisha",
  pondicherry: "puducherry",
  "jammu & kashmir": "jammu and kashmir",
};
const normState = (s: string) => STATE_ALIASES[norm(s)] ?? norm(s);

const BY_DISTRICT = new Map<string, MajorCity>();
for (const r of REGIONS) {
  const city: MajorCity = { key: r.key, name: r.city, state: r.state };
  for (const d of [r.district, ...(DISTRICT_ALIASES[r.key] ?? [])]) BY_DISTRICT.set(`${norm(d)}|${normState(r.state)}`, city);
}
for (const { districts, ...city } of EXTRA_CITIES) {
  for (const d of districts) BY_DISTRICT.set(`${norm(d)}|${normState(city.state)}`, city);
}

/** The major city a listing's district belongs to, or null for anything smaller. */
export function cityForDistrict(district: string, state: string): MajorCity | null {
  if (!district) return null;
  return BY_DISTRICT.get(`${norm(district)}|${normState(state)}`) ?? null;
}
