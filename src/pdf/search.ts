// Finds text in the pages of a PDF. A PDF stores a page as separate pieces of
// text, often a line or a word each, so a match can span several of them.

export type Piece = { str: string; hasEOL: boolean };
export type PageText = {
  text: string;
  // Where each piece starts in `text`.
  starts: number[];
};
/** A match, from `start` to `end` in the text of its page. */
export type Match = { page: number; start: number; end: number };
export type Point = { piece: number; offset: number };

export function joinPieces(pieces: Piece[]): PageText {
  let text = "";
  const starts = pieces.map(({ str, hasEOL }) => {
    const start = text.length;
    text += str;
    if (hasEOL) text += "\n";
    return start;
  });
  return { text, starts };
}

/** Ignores case, and lets a space in the query match the end of a line. */
export function queryPattern(query: string) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const escaped = words.map((word) =>
    word.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"),
  );
  return new RegExp(escaped.join("\\s+"), "giu");
}

export const findInPage = (
  { text }: PageText,
  pattern: RegExp,
  page: number,
): Match[] =>
  Array.from(text.matchAll(pattern), (match) => ({
    page,
    start: match.index,
    end: match.index + match[0].length,
  }));

function pieceAt(starts: number[], position: number) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (starts[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The pieces in which a match starts and ends. */
export function matchPoints(
  { starts }: PageText,
  { start, end }: Match,
): [Point, Point] {
  const first = pieceAt(starts, start);
  // The end can also be where the next piece starts. Stay in the last one.
  const last = pieceAt(starts, end - 1);
  return [
    { piece: first, offset: start - starts[first] },
    { piece: last, offset: end - starts[last] },
  ];
}
