// What to complete in C++ before Clang has read the code: keywords, the names in
// the project and those of the library, which bring their header.
import { cppLanguage } from "@codemirror/lang-cpp";
import { cppEdition, cppYear } from "../cppHeaders.ts";
import { isHeader } from "../language.ts";
import type { CppStandard, Doc } from "../model.ts";
import { resolveInclude } from "../paths.ts";
import { includeFolders } from "../project/projectOptions.ts";
import type { Word } from "./standardWords.ts";

const keywords = [
  [
    1998,
    "asm auto bool break case catch char class const const_cast continue default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new operator private protected public register reinterpret_cast return short signed sizeof static static_cast struct switch template this throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while",
  ],
  [
    2011,
    "alignas alignof char16_t char32_t constexpr decltype final noexcept nullptr override static_assert thread_local",
  ],
  [
    2020,
    "char8_t co_await co_return co_yield concept consteval constinit requires",
  ],
] as const;

// The names of the library, by header and the year they were added. It is only
// needed for C++, so it loads with the first such file.
type Names = Record<string, Record<string, string>>;
let library: { name: string; year: number; header: string }[] = [];
let loading: Promise<void> | undefined;
export function loadCppNames() {
  return (loading ??= import("./cppNames.generated.json", {
    with: { type: "json" },
  }).then(({ default: names }) => {
    const known = new Set<string>();
    for (const [header, groups] of Object.entries(names as Names))
      for (const [added, list] of Object.entries(groups))
        for (const name of list.split(" ")) {
          if (known.has(name)) continue;
          known.add(name);
          library.push({
            name,
            header,
            year: Math.max(
              cppYear(cppEdition.get(header)!),
              added === "0" ? 0 : cppYear(added),
            ),
          });
        }
  }));
}

// Headers that always bring others with them.
const brings: Record<string, string[]> = {
  iostream: ["istream", "ostream", "ios", "streambuf", "iosfwd", "string"],
  fstream: ["istream", "ostream", "ios", "streambuf", "iosfwd", "string"],
  sstream: ["istream", "ostream", "ios", "streambuf", "iosfwd", "string"],
  "bits/stdc++.h": [...cppEdition.keys()],
};

type Facts = { headers: string[]; names: Set<string>; whole: boolean };
const cache = new WeakMap<{ source: string }, Facts>();
const names =
  /^(Identifier|FieldIdentifier|TypeIdentifier|NamespaceIdentifier)$/;
function facts(part: { source: string }, caret?: number): Facts {
  const cached = caret === undefined && cache.get(part);
  if (cached) return cached;
  const source = part.source.slice(0, 200_000);
  const result: Facts = { headers: [], names: new Set(), whole: false };
  cppLanguage.parser.parse(source).iterate({
    enter({ name, from, to, node }) {
      if (name === "PreprocDirective") {
        const line = source.slice(from, to);
        const header = /^#\s*include\s*[<"]([^">]+)[">]/.exec(line);
        const macro = /^#\s*define\s+([A-Za-z_]\w*)/.exec(line);
        if (header) result.headers.push(header[1]);
        if (macro) result.names.add(macro[1]);
        return false;
      }
      if (
        name === "UsingDeclaration" &&
        /^using\s+namespace\s+std\s*;/.test(source.slice(from, to))
      )
        result.whole = true;
      if (!names.test(name) || node.firstChild) return;
      // Not the word that is being written, and not std::vector as "vector".
      if (caret !== undefined && from <= caret && caret <= to) return;
      const parent = node.parent;
      if (
        parent?.name.startsWith("Scoped") &&
        source.slice(parent.from, from).startsWith("std::")
      )
        return;
      result.names.add(source.slice(from, to));
    },
  });
  if (caret === undefined) cache.set(part, result);
  return result;
}

/**
 * `scope` is what comes before the word, such as "std::chrono::". Then only names
 * of the library in it are returned.
 */
export function cppWords(
  standard: CppStandard,
  file: Doc,
  files: Doc[],
  id: string,
  live: string,
  caret: number,
  scope = "",
): Word[] {
  const year = cppYear(standard);
  const headers = new Set<string>();
  const project = new Set<string>();
  let whole = false;
  const local = new Map(
    files.filter((f) => isHeader(f.name)).map((f) => [f.name, f]),
  );
  const folders = includeFolders(files, file.name);
  const visited = new Set<string>();
  function visit(part: { id: string; source: string }, path = file.name) {
    if (visited.has(part.id)) return;
    visited.add(part.id);
    const data = part.id === id ? facts({ source: live }, caret) : facts(part);
    for (const name of data.names) project.add(name);
    whole ||= data.whole;
    for (const name of data.headers) {
      headers.add(name);
      for (const other of brings[name] ?? []) headers.add(other);
      const header = resolveInclude(local, path, name, folders);
      if (header) visit(header, header.name);
    }
  }
  if (file.cells) {
    // Every C++ notebook includes them.
    for (const name of ["cstdio", "iostream"])
      for (const header of [name, ...(brings[name] ?? [])]) headers.add(header);
    for (const part of file.cells) {
      if (part.kind !== "markdown") visit(part);
      if (part.id === id) break;
    }
  } else visit(file);

  const words = new Map<string, Word>();
  const fromLibrary = (label: string, header: string) => {
    if (!words.has(label))
      words.set(label, {
        label,
        type: "variable",
        include: headers.has(header) ? undefined : `#include <${header}>`,
      });
  };
  if (scope) {
    const inside = scope.replace(/^(::)?std::/, "");
    if (inside === scope) return [];
    for (const { name, header, year: added } of library)
      if (added <= year && name.startsWith(inside)) {
        const rest = name.slice(inside.length);
        const deeper = rest.indexOf("::");
        if (deeper < 0) fromLibrary(rest, header);
        else if (!words.has(rest.slice(0, deeper)))
          words.set(rest.slice(0, deeper), {
            label: rest.slice(0, deeper),
            type: "namespace",
          });
      }
    return [...words.values()];
  }
  for (const [since, list] of keywords)
    if (year >= since)
      for (const label of list.split(" "))
        words.set(label, { label, type: "keyword" });
  for (const label of project)
    if (!words.has(label)) words.set(label, { label, type: "variable" });
  if (!words.has("std")) words.set("std", { label: "std", type: "namespace" });
  for (const { name, header, year: added } of library)
    if (added <= year && !name.includes("::"))
      fromLibrary(whole ? name : "std::" + name, header);
  return [...words.values()];
}
