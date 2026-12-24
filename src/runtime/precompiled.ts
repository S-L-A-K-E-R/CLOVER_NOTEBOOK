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

export const headersName = "clover_headers.cpp";
export const headersFile = "clover_headers.pch";

/** A program that includes every header of the standard that these do. */
export function standardHeaders(sources: string[]) {
  const names = new Set(
    sources.flatMap((source) => includesOf(source).map(({ name }) => name)),
  );
  return [...names]
    .filter((name) => cppEdition.has(name) || cHeaders.has(name))
    .sort()
    .map((name) => `#include <${name}>\n`)
    .join("");
}

// What Clang does instead of building a program.
export type Question = { action: string; output?: string; headers?: boolean };

/** Turns the arguments of a build into those of a question. */
export function questionArguments(args: string[], question: Question) {
  const result = args.map((arg) =>
    arg === "-emit-obj" ? question.action : arg,
  );
  if (question.output) result[result.indexOf("-o") + 1] = question.output;
  if (question.headers)
    result.splice(result.lastIndexOf("-x"), 0, "-include-pch", headersFile);
  return result;
}
