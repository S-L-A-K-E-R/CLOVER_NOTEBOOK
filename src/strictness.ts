import { msg } from "./i18n/translate.ts";

// How many warnings Clang gives. Clover offers a few levels instead of the
// options of the compiler, so that nobody has to know them to choose.
export const strictnessLevels = [
  "relaxed",
  "balanced",
  "strict",
  "expert",
] as const;
export type Strictness = (typeof strictnessLevels)[number];
// As calm as VS Code, whose default task compiles without any warning option.
export const defaultStrictness: Strictness = "relaxed";

const flags: Record<Strictness, string[]> = {
  // GCC only reports these two when it is asked to. Clang always does.
  relaxed: ["-Wno-switch", "-Wno-dangling-else"],
  balanced: ["-Wall"],
  strict: ["-Wall", "-Wextra"],
  expert: ["-Wall", "-Wextra", "-Wpedantic", "-Wconversion", "-Wshadow"],
};
// A later cell can use what this one declares, and running a cell again declares
// everything in it once more, inside the scope of the first time.
const notebookFlags = [
  "-Wno-unused-variable",
  "-Wno-unused-but-set-variable",
  "-Wno-unused-function",
  "-Wno-shadow",
];

export const strictnessNames: Record<Strictness, string> = {
  relaxed: msg("Relaxed"),
  balanced: msg("Balanced"),
  strict: msg("Strict"),
  expert: msg("Expert"),
};
export const strictnessDetails: Record<Strictness, string> = {
  relaxed: msg("Only likely mistakes, much like VS Code."),
  balanced: msg("Also leftovers, such as unused variables."),
  strict: msg("Also risky comparisons and unused parameters."),
  expert: msg("Also every conversion that can lose a value."),
};
/** As people write them after the name of a compiler. */
export const strictnessOptions = (strictness: Strictness) =>
  strictness === "relaxed" ? "" : flags[strictness].join(" ");

export const warningFlags = (strictness: Strictness, notebook = false) => [
  ...flags[strictness],
  ...(notebook ? notebookFlags : []),
];

/** Until December 2026 there was only a switch for what is "strict" now. */
export function restoreStrictness(saved: {
  strictness?: unknown;
  warnings?: unknown;
}): Strictness {
  const known = strictnessLevels.find((level) => level === saved.strictness);
  return known ?? (saved.warnings === false ? "relaxed" : "strict");
}
