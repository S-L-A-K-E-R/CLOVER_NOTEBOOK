import { cppLanguage } from "@codemirror/lang-cpp";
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
  cppLanguage.parser.parse(source).iterate({
    enter({ name, from, to }) {
      if (name !== "LineComment" && name !== "BlockComment") return;
      const text = source.slice(from, to).replace(/\*\/$/, "");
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
    },
  });
  return result;
}

export function tasks(files: Doc[]) {
  return files.flatMap((doc) => {
    if (!doc.cells && !/\.[ch]$/.test(doc.name)) return [];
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
