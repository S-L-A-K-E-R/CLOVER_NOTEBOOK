import { buildFile } from "../editor/buildFiles.ts";
import { cToken } from "../editor/preprocessor.ts";
import { isCodeFile } from "../language.ts";
import type { Doc } from "../model.ts";
import { basename } from "../paths.ts";

// Finds where a file's text names other files, without deciding which ones.

// Where such a path starts, which decides how it is looked up.
export type MentionKind =
  // #include "…", #include <…>, and #embed.
  | "quoted"
  | "angled"
  // A text in C, such as the name that fopen gets. Programs start in the root.
  | "string"
  | "link"
  // `list.c` in the prose of a Markdown file.
  | "prose"
  // A word in a build file, a script or a project file.
  | "word"
  // The same after a variable, as in $(SRC)/list.c.
  | "variable"
  // list.o in a Makefile, which stands for list.c.
  | "object";

export type Mention = {
  from: number;
  to: number;
  path: string;
  kind: MentionKind;
  // May be only the name of a folder, such as "src".
  folder?: boolean;
};

export type Part = { id: string; source: string; mentions: () => Mention[] };

const longestText = 1024 * 1024;

// Project files and scripts that list sources. Prose and data are left out,
// because the same word means something else there.
const listsFiles =
  /\.(sh|bash|zsh|bat|cmd|ps1|jsonc?|ya?ml|toml|cfg|ini|ninja|cbp|vcxproj|filters|dev|pro|pri|xml|bazel)$|^(meson\.build|build|dockerfile|\.gitignore|\.gitattributes)$/i;

/** The texts of a file that can name others: itself, or each cell. */
export function parts(doc: Doc): Part[] {
  if (doc.cells)
    return doc.cells.map(({ id, source, kind }) => ({
      id,
      source,
      mentions: () => (kind === "markdown" ? inMarkdown : inC)(source),
    }));
  const { id, source } = doc;
  if (doc.bytes || source.length > longestText) return [];
  const read = reader(doc.name);
  return read ? [{ id, source, mentions: () => read(source) }] : [];
}

function reader(path: string): ((source: string) => Mention[]) | undefined {
  const name = basename(path);
  if (isCodeFile(name)) return inC;
  if (/\.(md|markdown)$/i.test(name)) return inMarkdown;
  const build = buildFile(name)?.label;
  if (build === "Makefile") return inMakefile;
  if (build === "CMake") return inCMake;
  if (!listsFiles.test(name)) return;
  if (/^clover-(library|project)\.json$|\.(cbp|vcxproj|dev)$/i.test(name))
    return (source) => words(source, () => true);
  return (source) =>
    words(/\.(jsonc?|xml|filters)$/i.test(name) ? source : noComments(source));
}

// The same length, so that positions stay right.
const blank = (text: string) => text.replace(/[^\n]/g, " ");
const noComments = (source: string) =>
  source.replace(/(^|\s)#.*/gm, (text) => blank(text));

const include =
  /^([ \t]*#[ \t]*(?:include|include_next|import|embed)[ \t]*)(?:"([^"\n]+)"|<([^>\n]+)>)/gm;
const hasInclude =
  /(\b__has_(?:include|embed)[ \t]*\([ \t]*)(?:"([^"\n]+)"|<([^>\n]+)>)/g;

function inC(source: string): Mention[] {
  const found: Mention[] = [];
  for (const pattern of [include, hasInclude])
    for (const match of source.matchAll(pattern)) {
      const path = match[2] ?? match[3];
      const from = match.index + match[1].length + 1;
      const kind = match[2] === undefined ? "angled" : "quoted";
      found.push({ from, to: from + path.length, path, kind });
    }
  const included = new Set(found.map(({ from }) => from));
  for (const { 0: text, index } of source.matchAll(cToken)) {
    // Without an extension or a folder, it is more likely a word.
    if (!/^"[^"\\]*[./][^"\\]*"$/.test(text) || included.has(index + 1))
      continue;
    const path = text.slice(1, -1);
    found.push({
      from: index + 1,
      to: index + 1 + path.length,
      path,
      kind: "string",
    });
  }
  return found;
}

const fence =
  /^( {0,3})(`{3,}|~{3,})([^\n]*)\n([^]*?)(?:^ {0,3}\2[`~]*[ \t]*$|$(?![^]))/gm;
const commandLanguage =
  /^\s*(sh|bash|shell|zsh|console|make|makefile|cmake)\b/i;
const linkStarts = [
  /\]\(\s*(<[^>\n]*>|[^\s()<]+(?:\([^\s()]*\)[^\s()]*)*)/g,
  /^ {0,3}\[[^\]\n]+\]:\s*(<[^>\n]*>|\S+)/gm,
  /\b(?:src|href)\s*=\s*("[^"\n]*"|'[^'\n]*')/g,
];

function inMarkdown(source: string): Mention[] {
  const found: Mention[] = [];
  const text = source.replace(fence, (block, indent, mark, info, code, at) => {
    if (commandLanguage.test(info)) {
      const start = at + indent.length + mark.length + info.length + 1;
      const makes = /^\s*make/i.test(info);
      for (const mention of makes ? inMakefile(code) : words(noComments(code)))
        found.push({
          ...mention,
          from: mention.from + start,
          to: mention.to + start,
        });
    }
    return blank(block);
  });
  const prose = text.replace(/`([^`\n]+)`/g, (code, path: string, at) => {
    if (/^[^\s]*[./][^\s]*$/.test(path))
      found.push({
        from: at + 1,
        to: at + 1 + path.length,
        path,
        kind: "prose",
      });
    return blank(code);
  });
  for (const pattern of linkStarts)
    for (const match of prose.matchAll(pattern)) {
      const wrapped = /^[<"']/.test(match[1]);
      const address = wrapped ? match[1].slice(1, -1) : match[1];
      const path = /^[^?#]*/.exec(address)![0];
      if (!path || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(path)) continue;
      const from =
        match.index + match[0].lastIndexOf(match[1]) + (wrapped ? 1 : 0);
      found.push({ from, to: from + path.length, path, kind: "link" });
    }
  return found;
}

// A bare name after these is a folder. Elsewhere, "test" is likely a target.
const inMakefile = (source: string) =>
  words(
    noComments(source),
    (before) =>
      /(-[ILC]\s*|(^|\n)\s*[\w.-]+\s*[:?+]{0,3}=[^\n]*|\bcd\s+)$/.test(before),
    true,
  );
const folderCommand =
  /\b(add_subdirectory|include_directories|target_include_directories|link_directories|target_link_directories|aux_source_directory)\s*\([^()]*$/i;
const inCMake = (source: string) =>
  words(noComments(source), (before) => folderCommand.test(before));

const variable = String.raw`(?:\$\([\w.-]+\)|\$\{[\w.-]+\}|\$\w+|%\w+%)[\\/]`;
// Variables that stand for the folder of the file itself, or for the root.
const known =
  /^\$[({]?(workspaceFolder|workspaceRoot|CMAKE_SOURCE_DIR|CMAKE_CURRENT_SOURCE_DIR|CMAKE_CURRENT_LIST_DIR|PROJECT_SOURCE_DIR|CURDIR|PWD|ProjectDir|srcdir|top_srcdir)[)}]?[\\/]$/;
const word = new RegExp(
  String.raw`(${variable})?([\w.@+~%*?\\/\u0080-\uffff-]+)`,
  "g",
);
const spaced = /"([^"\n]* [^"\n]*)"/g;

function words(
  source: string,
  isFolder: (before: string) => boolean = () => false,
  objects = false,
): Mention[] {
  const found: Mention[] = [];
  for (const match of source.matchAll(word)) {
    const [, prefix = "", rest] = match;
    // -Iinclude is one word, and a sentence can end with a name.
    const option = /^-(?:isystem|[ILC])/.exec(rest)?.[0] ?? "";
    const path = rest.slice(option.length).replace(/\.+$/, "");
    if (!path) continue;
    const from = match.index + prefix.length + option.length;
    const folder =
      !!option || isFolder(source.slice(Math.max(0, from - 2000), from));
    if (!folder && !/[./\\]/.test(path)) continue;
    const object = objects && /\.(o|obj|d)$/.test(path);
    found.push({
      from,
      to: from + path.length,
      path,
      kind: object
        ? "object"
        : prefix && !known.test(prefix)
          ? "variable"
          : "word",
      folder,
    });
  }
  // Names with spaces only count as a whole.
  for (const match of source.matchAll(spaced)) {
    const from = match.index + 1;
    const path = match[1];
    found.push({ from, to: from + path.length, path, kind: "word" });
  }
  return found;
}
