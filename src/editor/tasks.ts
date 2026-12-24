import { isCodeFile } from "../language.ts";
import type { Doc } from "../model.ts";

export const tags = ["TODO", "FIXME", "BUG"] as const;
export type Tag = (typeof tags)[number];
type Task = {
  tag: Tag;
  line: number;
  col: number;
  detail: string;
};

// Finds the tags in the text of a comment, for the list and for the editor.
export function findTags(comment: string) {
  return [...comment.matchAll(/\b(TODO|FIXME|BUG)\b/gi)].map((match) => ({
    tag: match[0].toUpperCase() as Tag,
    index: match.index,
  }));
}

// Comments, and the strings and characters that can contain something that looks
// like one. A backslash at the end of a line continues it. An apostrophe alone,
// as in 1'000 or "#error don't", starts nothing. Parsing the code instead takes
// over ten times longer, which shows in a project with many files.
const token =
  /\/\/(?:\\\r?\n|[^\n])*|\/\*[^]*?(?:\*\/|$)|"(?:\\[^]|[^"\\\n])*"?|'(?:\\[^]|[^'\\\n]){1,10}'/g;

const cache = new WeakMap<{ source: string }, Task[]>();

function comments(unit: { source: string }) {
  const cached = cache.get(unit);
  if (cached) return cached;
  const { source } = unit;
  const result: Task[] = [];
  cache.set(unit, result);
  if (!findTags(source).length) return result;
  let start = 0,
    line = 1,
    newline = source.indexOf("\n");
  for (const { 0: match, index: from } of source.matchAll(token)) {
    if (match[0] !== "/") continue;
    const text = match.replace(/\*\/$/, "");
    const found = findTags(text);
    for (const [i, { tag, index }] of found.entries()) {
      const pos = from + index;
      while (newline >= 0 && newline < pos) {
        start = newline + 1;
        line++;
        newline = source.indexOf("\n", start);
      }
      const detail = text
        .slice(index + tag.length, found[i + 1]?.index)
        .split("\n", 1)[0]
        .replace(/^\s*[:\-]?\s*/, "")
        .trim();
      result.push({
        tag,
        line,
        col: pos - start + 1,
        detail,
      });
    }
  }
  return result;
}

export function tasks(files: Doc[]) {
  return files.flatMap((doc) => {
    if (!doc.cells && !isCodeFile(doc.name)) return [];
    return (doc.cells ?? [doc]).flatMap((unit, i) => {
      if ("kind" in unit && unit.kind === "markdown") return [];
      return comments(unit).map((t) => ({
        ...t,
        doc,
        cell: doc.cells ? unit.id : undefined,
        number: i + 1,
      }));
    });
  });
}
