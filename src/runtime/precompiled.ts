// The headers of the C++ library take Clang most of a second to read. For the
// editor's questions about a program it reads them once and keeps the result.
// That result comes first in every later question, and the #include lines then
// find their headers there.
import { cppEdition } from "../cppHeaders.ts";
import { includesOf } from "../userLibraries/library.ts";

const cHeaders = new Set(
  "assert ctype errno fenv float inttypes limits locale math signal stdarg stddef stdint stdio stdlib string time wchar wctype"
    .split(" ")
    .map((name) => name + ".h"),
);

// One set has the headers of the standard, the other those of libraries too.
// A setting of the program, such as a macro before the #include, has no effect
// on them. That matters for suggestions, but not for finding names.
export const sets = ["standard", "libraries"] as const;
export type HeaderSet = (typeof sets)[number];
export const headersSource = (set: HeaderSet) => `clover_${set}.cpp`;
export const headersFile = (set: HeaderSet) => `clover_${set}.pch`;

/** A program that includes every one of these headers that the sources do. */
export function headersOf(sources: string[], libraries: string[] = []) {
  const others = new Set(libraries);
  const lines = new Set(
    sources
      .flatMap(includesOf)
      .filter(
        ({ name }) =>
          cppEdition.has(name) || cHeaders.has(name) || others.has(name),
      )
      .map(({ name }) => `#include <${name}>\n`),
  );
  return [...lines].sort().join("");
}

// What Clang does instead of building a program.
export type Question = { action: string; output?: string; set?: HeaderSet };

/** Turns the arguments of a build into those of a question. */
export function questionArguments(args: string[], question: Question) {
  const result = args.map((arg) =>
    arg === "-emit-obj" ? question.action : arg,
  );
  if (question.output) result[result.indexOf("-o") + 1] = question.output;
  if (question.set)
    result.splice(
      result.lastIndexOf("-x"),
      0,
      "-include-pch",
      headersFile(question.set),
    );
  return result;
}
