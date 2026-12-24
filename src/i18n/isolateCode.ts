import type { Catalog } from "./translate.ts";

// In a sentence that runs from right to left, the signs around a Latin word move
// to its other side: ".c" becomes "c." and "C++" becomes "++C". These marks keep
// such a word in one piece.
const start = "\u2066",
  end = "\u2069";
const code =
  /(?<![\w<{/])(?:[.#\-]+[A-Za-z][\w.\-]*|[A-Za-z][\w.\-]*(?:\+\+|\(\))|(?:Ctrl|Alt|Shift)(?: ?\+ ?(?:Ctrl|Alt|Shift))* ?\+ ?(?:[A-Z]\w*|[^\w\s])|<[\w/]+\.h>|(?:\d[\d.,]*|\{\w+\}) (?:px|KB|MB|KiB|MiB|ms)\b|[!<>=]=)/g;

const isolated = (text: string) =>
  text.replace(code, (word) => start + word + end);

export const isolateCode = (catalog: Catalog): Catalog =>
  Object.fromEntries(
    Object.entries(catalog).map(([english, translation]) => [
      english,
      typeof translation === "string"
        ? isolated(translation)
        : Object.fromEntries(
            Object.entries(translation).map(([kind, form]) => [
              kind,
              isolated(form),
            ]),
          ),
    ]),
  );
