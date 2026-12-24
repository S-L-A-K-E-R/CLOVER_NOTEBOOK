// Reads a check file from ./c and turns it into a C program. A check looks like
//
//   CHECK("strlen") {
//       return strlen(str("clover")) == 6;
//   }
//
// The title names the features it covers. Comments at the top of the body can
// describe what happens outside the C program, such as `// prints: text`.
import type { Chart } from "../charts.ts";
import { cHeader } from "../cppHeaders.ts";
import type { Language } from "../language.ts";
import type { CppStandard, Series } from "../model.ts";
import type { Controls } from "../runtime/protocol.ts";

export type Shape = [
  number,
  number,
  number,
  number,
  number,
  // The color as RRGGBBAA
  string,
  string,
];
export type Expected = {
  // Lines typed when the check asks for input
  input?: string;
  // Mouse and keys reported when the check presents a frame
  controls?: Controls;
  // Exact terminal output, apart from a final line break
  prints?: string;
  // Text that the error output must contain
  errors?: string;
  // The exit code, or a deliberate crash, that ends the program
  exits?: number;
  // The C++ standard that it needs, if that is not the default one
  standard?: CppStandard;
  // C23 does not have it anymore
  removed?: "c23";
  traps?: boolean;
  draws?: Shape[];
  plots?: Series[];
  charts?: Chart[];
  // Title, width, height and the pixels as hexadecimal bytes
  pictures?: [string, number, number, string][];
  // Title, seconds and the first samples, as 16-bit numbers
  sounds?: [string, number, number[]][];
};
export type Check = {
  title: string;
  names: string[];
  expected: Expected;
  // Its lines in the file, from the first up to but excluding the last
  from: number;
  to: number;
};
export type CheckFile = { lines: string[]; checks: Check[] };

const keys = {
  standard: "text",
  removed: "text",
  input: "text",
  prints: "text",
  errors: "text",
  controls: "json",
  exits: "json",
  traps: "json",
  draws: "json",
  plots: "json",
  charts: "json",
  pictures: "json",
  sounds: "json",
} as const;

function expectation(line: string): Expected {
  const match = /^\s*\/\/ (\w+): ?(.*)$/.exec(line);
  if (!match || !(match[1] in keys)) return {};
  const [, key, value] = match;
  return {
    [key]: JSON.parse(
      keys[key as keyof typeof keys] === "json" ? value : `"${value}"`,
    ),
  };
}

export function parseChecks(source: string): CheckFile {
  const lines = source.split("\n");
  const checks: Check[] = [];
  for (let from = 0; from < lines.length; from++) {
    const title = /^CHECK\("(.+?)"\) \{/.exec(lines[from])?.[1];
    if (!title) continue;
    let to = from + 1;
    if (!lines[from].endsWith("}")) {
      while (to < lines.length && lines[to] !== "}") to++;
      if (to === lines.length) throw Error(`Close the check for ${title}.`);
      to++;
    }
    const expected = Object.assign(
      {},
      ...lines.slice(from + 1, to).map(expectation),
    ) as Expected;
    // "printf: flags" looks at one part of printf and counts on its own.
    checks.push({
      title,
      names: title.includes(": ") ? [title] : title.split(", "),
      expected,
      from,
      to,
    });
    from = to - 1;
  }
  return { lines, checks };
}

/** The checks for a standard: C23 also removed a few names. */
export const checksIn = ({ checks }: CheckFile, c23: boolean) =>
  c23 ? checks.filter(({ expected }) => expected.removed !== "c23") : checks;

// Keep only the selected checks. Removed ones leave blank lines behind, so
// compiler messages still point at the right line of the check file.
export function checkProgram(
  { lines, checks }: CheckFile,
  selected: Check[],
  language: Language = "c",
) {
  const output = [...lines];
  for (const check of checks) {
    const index = selected.indexOf(check);
    if (index < 0) output.fill("", check.from, check.to);
    else
      output[check.from] = output[check.from].replace(
        /^CHECK\(".+?"\)/,
        `static int clover_check_${index}(void)`,
      );
  }
  const list = selected.map((_, i) => `clover_check_${i}`).join(", ");
  // main.c is always C, and C++ gives constants a name for one file only.
  const shared =
    language === "c++"
      ? `extern "C" { extern int (*const clover_checks[])(void); extern const int clover_check_count; }\n`
      : "";
  return `#include "check.h"
${shared}#line 1 "check.c"
${output.join("\n")}
int (*const clover_checks[])(void) = {${list || "0"}};
const int clover_check_count = ${selected.length};
`;
}

/**
 * The check files of a library, from this folder. Those of C also have to work
 * in C++, where cpp/ can have more, and in C23, where c23/ has what it added. The standard library has cpp/std/. `known` has every path, with "./" before it.
 */
export function checkFiles(
  header: string,
  language: Language,
  known: Record<string, unknown>,
  c23 = false,
) {
  const fromC = cHeader(header);
  if (!header.endsWith(".h") && !fromC) return [`cpp/std/${header}.cpp`];
  if (fromC) header = fromC;
  const stem = header.slice(header.lastIndexOf("/") + 1).replace(/\.h$/, "");
  const files = [`c/${stem}.c`];
  if (language === "c++") files.push(`cpp/${stem}.cpp`);
  else if (c23) files.push(`c23/${stem}.c`);
  return files.filter((path) => "./" + path in known);
}
