import { cppEdition } from "../cppHeaders.ts";
import { isCppSource, languageOf, type Language } from "../language.ts";
import { basename, dirname, join, parents, resolvePath } from "../paths.ts";
import type { Source } from "../runtime/protocol.ts";

// A C or C++ library that the user added. It is kept in this browser, apart from the
// workspaces, and every workspace can include it. docs/libraries.md describes
// what a library looks like.
export type UserLibrary = {
  // New each time it is added or updated, so what was compiled from an older
  // version is never mistaken for this one.
  key: string;
  name: string;
  version?: string;
  description?: string;
  license?: string;
  // An https address.
  documentation?: string;
  keywords: string[];
  // Which programs can include it. Without it, those in C, and mostly in C++ too.
  // Its own files can be in both.
  language?: Language;
  // For its C++ files, such as "gnu++20".
  cppStandard?: string;
  // For its C files, if the library says so.
  cStandard?: string;
  // As programs include them, the main one first.
  headers: string[];
  // Where programs find them. "" is the library's own folder.
  includeFolders: string[];
  // Folders that only the library's own files include from.
  privateFolders: string[];
  // The C and C++ files to compile.
  sources: string[];
  // Single-file libraries keep their code in the header, behind a macro.
  implementations: { header: string; macro: string }[];
  // "NAME" or "NAME=value", for the library and the programs that use it.
  defines: string[];
  // Programs that show how to use it.
  examples: string[];
  files: Source[];
  origin?: LibraryOrigin;
};
// Where to look for a newer version.
export type LibraryOrigin = {
  // "owner/name" on GitHub
  path: string;
  // Without one, the default branch.
  branch?: string;
  folder: string;
};

// Two libraries can't differ only in case, like two files.
export const libraryId = ({ name }: Pick<UserLibrary, "name">) =>
  name.toLowerCase();

export const manifestName = "clover-library.json";

export type Include = { name: string; quoted: boolean; conditional: boolean };

// The includes of a file, and whether an #if decides about them. A guard around
// the whole file does not count.
export function includesOf(source: string): Include[] {
  if (!source.includes("include")) return [];
  const found: Include[] = [];
  let depth = 0;
  let guard = false;
  let previous = "";
  for (const line of source.split("\n")) {
    const directive = /^\s*#\s*(\w+)\s*(.*)/.exec(line);
    if (!directive) continue;
    const [, word, rest] = directive;
    if (word.startsWith("if")) {
      depth++;
      previous = word === "ifndef" ? rest.trim().split(/\s/)[0] : "";
      continue;
    }
    if (word === "endif") {
      if (--depth === 0) guard = false;
    } else if (word === "define" && depth === 1 && previous) {
      guard ||= rest.trim() === previous;
    } else if (word === "include") {
      const match = /^([<"])([^">]+)[">]/.exec(rest);
      if (match)
        found.push({
          name: match[2],
          quoted: match[1] === '"',
          conditional: depth > (guard ? 1 : 0),
        });
    }
    previous = "";
  }
  return found;
}

// The file that a program gets for this include, if the library has it.
export function publicFile(library: UserLibrary, header: string) {
  const paths = library.includeFolders.map((folder) => join(folder, header));
  return library.files.find((file) => paths.includes(file.path));
}

export const isHeader = (path: string) => /\.(h|hh|hpp|hxx|h\+\+)$/i.test(path);

// An extern "C" in a part for C++ alone, at most a few lines below its #if.
const forBoth =
  /^[ \t]*#[ \t]*if[^\n]*__cplusplus[^\n]*\n(?:[^\n]*\n){0,4}?[^\n]*\bextern\s+"C"/m;

// Whether only C++ can include this library. A header for both languages puts
// its functions in extern "C", and without that no C program can call a C++ file.
export function languageOfLibrary(
  header: Source,
  files: Source[],
  folders: string[],
  sources: string[],
): Language | undefined {
  const start = basename(header.path);
  if (languageOf({ name: start, source: "" }) === "c++") return "c++";
  if (forBoth.test(header.content)) return;
  if (sources.some(isCppSource)) return "c++";
  // Many headers of C++ end in .h, and some only include the others.
  const found = new Set([header]);
  for (const file of found) {
    if (languageOf({ name: file.path, source: file.content }) === "c++")
      return "c++";
    for (const { name, conditional } of includesOf(file.content)) {
      if (conditional) continue;
      if (cppEdition.has(name) && !name.endsWith(".h")) return "c++";
      const paths = [dirname(file.path), ...folders].map((folder) =>
        resolvePath(join(folder, name)),
      );
      const next = files.find(({ path }) => paths.includes(path));
      if (next) found.add(next);
    }
  }
}

// All folders that the files are in.
export const foldersOf = (files: Pick<Source, "path">[]) => [
  ...new Set(files.flatMap((file) => parents(file.path))),
];

// "greet.h" for the library "greet", then "json.hpp" for "ada_json" and
// "CLI/CLI.hpp", which is named like its folder. Otherwise the one nearest to
// the top.
export function sortHeaders(headers: string[], name: string) {
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const wanted = plain(name).replace(/^lib/, "");
  const rank = (header: string) => {
    const stem = plain(basename(header).replace(/\.\w+$/, ""));
    if (stem === wanted || stem === "lib" + wanted) return 0;
    if (stem.length > 2 && wanted.endsWith(stem)) return 1;
    return stem === plain(basename(dirname(header))) || stem === "all" ? 2 : 3;
  };
  return [...headers].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.split("/").length - b.split("/").length ||
      (a < b ? -1 : 1),
  );
}
