import type { Prisma } from "@prisma/client";

/**
 * Names that bulk imports (spreadsheets, map data) leave behind when a
 * business has no real name. A listing called "#NA" or "null" makes the whole
 * site look broken, so these never reach public pages. The rows stay in the
 * database for admins to fix or merge.
 */
export const PLACEHOLDER_NAMES = [
  "#na",
  "#n/a",
  "na",
  "n/a",
  "n.a",
  "n.a.",
  "null",
  "nil",
  "none",
  "undefined",
  "nan",
  "unknown",
  "unnamed",
  "no name",
  "noname",
  "not available",
  "#value!",
  "#ref!",
  "#name?",
];

/**
 * True when `name` can be shown publicly: not blank, not a placeholder, and
 * with at least two letters or digits in any script (so "-", "...", "#" and
 * "?" are out, while short real names like "A1" or "ओम" stay).
 */
export function isValidBusinessName(name: string | null | undefined): name is string {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_NAMES.includes(trimmed.toLowerCase())) return false;
  const alnum = trimmed.match(/[\p{L}\p{N}]/gu);
  return !!alnum && alnum.length >= 2;
}

/**
 * Database-side part of the same check, for every public listing query. It
 * catches the placeholders and blanks; the rarer punctuation-only names are
 * dropped in code with isValidBusinessName.
 */
export const VALID_NAME_WHERE: Prisma.PropertyWhereInput = {
  NOT: [{ name: { in: PLACEHOLDER_NAMES, mode: "insensitive" } }, { name: { in: ["", " "] } }],
};
