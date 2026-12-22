import type { Doc } from "../model.ts";

// The language parser keeps macro bodies and #if conditions as opaque text.
// This reads C the way the preprocessor does: as a flat list of names, with
// comments, strings and numbers skipped.
export type Word = {
  name: string;
  from: number;
  to: number;
  // The directive this word belongs to, such as "define" or "ifdef".
  directive?: string;
  // The name introduced by a #define.
  defines?: boolean;
  // Part of a header's file name, as in #include <time.h>.
  header?: boolean;
  // A macro's own parameter, which hides any outer meaning of the name.
  parameter?: boolean;
  // Joined to its neighbor by # or ##, so its spelling is part of the result.
  pasted?: boolean;
};

const token =
  /\/\/(?:\\\r?\n|[^\n])*|\/\*[^]*?(?:\*\/|$)|"(?:\\[^]|[^"\\\n])*"?|'(?:\\[^]|[^'\\\n])*'?|\.?\d(?:[eEpP][+-]|'?\w|\.)*|[a-zA-Z_]\w*|\\\r?\n|\n|##?|\S/g;

export function words(source: string): Word[] {
  const found: Word[] = [];
  let lineStart = true;
  // Undefined outside a directive, "" between its # and its keyword.
  let directive: string | undefined;
  let named = false;
  let inParameters = false;
  let inHeader = false;
  let parameters = new Set<string>();
  // The word just before the current token, and whether # or ## came before it.
  let previous: Word | undefined;
  let paste = false;
  for (const match of source.matchAll(token)) {
    const text = match[0];
    const from = match.index;
    if (text === "\n") {
      lineStart = true;
      directive = previous = undefined;
      named = inParameters = inHeader = paste = false;
      parameters = new Set();
      continue;
    }
    if (/^(\/[/*]|\\\r?\n)/.test(text) || text === "\r") continue;
    if (lineStart && text === "#") {
      lineStart = false;
      directive = "";
      continue;
    }
    lineStart = false;
    const before = previous;
    previous = undefined;
    if (directive !== undefined && text[0] === "#") {
      if (text === "##" && before) before.pasted = true;
      paste = true;
      continue;
    }
    const pasted = paste;
    paste = false;
    if (inParameters && text === ")") inParameters = false;
    if (directive === "include" && text === "<") inHeader = true;
    if (!/^[a-zA-Z_]/.test(text)) continue;
    if (directive === "") {
      directive = text;
      continue;
    }
    // The rest of these lines is prose for the reader.
    if (directive === "error" || directive === "warning") continue;
    const word: Word = { name: text, from, to: from + text.length };
    if (directive) word.directive = directive;
    if (pasted) word.pasted = true;
    if (inHeader) word.header = true;
    if (directive === "define" && !named) {
      named = word.defines = true;
      // Only a parenthesis that touches the name starts a parameter list.
      inParameters = source[word.to] === "(";
    } else if (inParameters || parameters.has(text)) {
      parameters.add(text);
      word.parameter = true;
    }
    found.push(word);
    previous = word;
  }
  return found;
}

export type Occurrence = { id: string; from: number; to: number };
export type DocWord = Word & Occurrence;

export function docWords(doc: Doc): DocWord[] {
  const parts = doc.cells?.filter((c) => c.kind !== "markdown") ?? [doc];
  return parts.flatMap(({ id, source }) =>
    words(source).map((word) => ({ ...word, id })),
  );
}

export type Macro = {
  name: string;
  definition: Occurrence;
  occurrences: Occurrence[];
};

export function usesOf(all: DocWord[], name: string) {
  return all.filter((w) => w.name === name && !w.parameter && !w.header);
}

// The preprocessor replaces a macro's name wherever it appears, whatever the
// scope, so every use in the document belongs to the same macro.
export function findMacro(all: DocWord[], name: string): Macro | undefined {
  const uses = usesOf(all, name);
  const definition = uses.find((w) => w.defines);
  return definition && { name, definition, occurrences: uses };
}

export function macroAt(doc: Doc, id: string, offset: number) {
  const all = docWords(doc);
  const word = all.find(
    (w) => w.id === id && w.from <= offset && offset <= w.to,
  );
  if (word && !word.parameter && !word.header) return findMacro(all, word.name);
}
