// Which language a file is written in. Clover decides it from the name, as
// compilers do, and never asks.
import type { Doc } from "./model.ts";

export type Language = "c" | "c++";

const cppSource = /\.(cpp|cc|cxx|C)$/;
const cppHeader = /\.(hpp|hh|hxx|h\+\+|H|ipp|tpp|txx|tcc|inl)$/;

export const isCppSource = (path: string) => cppSource.test(path);
/** A file that is compiled by itself, in either language. */
export const isSource = (path: string) =>
  path.endsWith(".c") || cppSource.test(path);
/** A file that others include. */
export const isHeader = (path: string) =>
  path.endsWith(".h") || cppHeader.test(path);
export const isCodeFile = (path: string) => isSource(path) || isHeader(path);

// What no C header has outside comments and texts. "class" can be a name in C.
const onlyCpp =
  /^\s*(#\s*include\s*<(\w+|experimental\/\w+)>|namespace\b|template\s*<|using\s+\w|class\s+\w+[^;()=,]*(\{|;|$)|(public|private|protected)\s*:)|\b(std::|constexpr\s+\w|noexcept\b|static_cast\s*<)/m;
const cppGuard = /^\s*#\s*if(def\b.*|.*\bdefined\b.*)\b__cplusplus\b/m;
const withoutComments = (source: string) =>
  source.replace(
    /\/\*[\s\S]*?\*\/|\/\/.*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
    "",
  );

// Stricter than for a header, whose language is open: a .c file is C unless
// something in it can only be C++. "class" and "template" are names in C, and
// "::" is only part of an attribute, as in [[gnu::packed]].
const surelyCpp =
  /^\s*(#\s*include\s*<([a-z_]+|experimental\/\w+)>|using\s+namespace\s+\w|(inline\s+)?namespace(\s+[\w:]+)?\s*\{|template\s*<\s*(typename|class|int|bool|auto|size_t|>)|class\s+\w+\s*(final\s*)?(:\s*\w[^;{]*)?\{)|\b[A-Za-z_]\w*\s?::\s?~?[A-Za-z_]|\b(cout\s*<<|cin\s*>>)/m;
/** Whether a .c file has C++ in it. */
export const looksLikeCpp = (source: string) =>
  !source.includes("__cplusplus") &&
  surelyCpp.test(withoutComments(source).replace(/\[\[[^\]]*\]\]/g, ""));

// Both languages use .h. Its contents tell, and otherwise the files around it.
function headerLanguage(file: Doc, files: Doc[]): Language {
  // A header for both guards what only one of them understands.
  if (cppGuard.test(file.source)) return "c";
  if (onlyCpp.test(withoutComments(file.source))) return "c++";
  return workspaceLanguage(files);
}

const cppNotebook = ".cppcnb";
export const isNotebook = (path: string) =>
  path.endsWith(".ccnb") || path.endsWith(cppNotebook);
/** The name of a notebook once it is in this language. */
export const notebookName = (path: string, language: Language) =>
  path.replace(/\.(ccnb|cppcnb)$/, language === "c++" ? cppNotebook : ".ccnb");

/** The language of a workspace with programs in only one of them, or else C. */
export const workspaceLanguage = (files: Doc[]): Language =>
  files.some((f) => isCppSource(f.name)) &&
  !files.some((f) => f.name.endsWith(".c"))
    ? "c++"
    : "c";

/** `files` are those of the workspace. */
export function languageOf(
  file: Pick<Doc, "name" | "source" | "cells" | "language">,
  files: Doc[] = [],
): Language {
  // The first C++ notebooks were .ccnb files that say so inside.
  if (file.cells)
    return file.name.endsWith(cppNotebook) ? "c++" : (file.language ?? "c");
  if (cppSource.test(file.name) || cppHeader.test(file.name)) return "c++";
  return file.name.endsWith(".h") ? headerLanguage(file as Doc, files) : "c";
}

export const languageNames: Record<Language, string> = { c: "C", "c++": "C++" };
