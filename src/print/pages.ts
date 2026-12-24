import type { PrintOptions } from "./options.ts";
import { characterWidth, type Section } from "./sections.ts";

// Divides files into pages. Every line has the same height and every character
// the same width, so this needs no browser and stays quick with a big project.
// All sizes are in points.

export const paperSizes = {
  a4: { name: "A4", width: 595, height: 841 },
  letter: { name: "letter", width: 612, height: 792 },
};
const margin = { x: 40, top: 34, bottom: 34 };
const headerHeight = 24;
const footerHeight = 22;
const segmentGap = 16;
const contentsLine = 18;
const contentsTitle = 52;
const numberGap = 12;

// The name above the code of a file. The bar of a window is always there.
const titleHeights = { clover: 26, simple: 24, window: 24, listing: 26 };

/** Part of a line that fits the width, or what stands between blocks. */
export type Row = {
  kind: "line" | "label" | "gap";
  block: number;
  line: number;
  from: number;
  to: number;
  // Columns before the rest of a line that was too long.
  indent: number;
};
export type Segment = {
  section: number;
  // Whether the file starts here.
  first: boolean;
  rows: Row[];
  height: number;
};
export type Page =
  | { kind: "title"; height: number }
  | { kind: "contents"; height: number; sections: number[] }
  | { kind: "code"; height: number; segments: Segment[] };

export type Layout = {
  width: number;
  height: number;
  lineHeight: number;
  // The room for the line numbers of each file.
  numberWidths: number[];
  titleHeight: number;
  padding: { x: number; y: number };
};
export type Plan = {
  sections: Section[];
  options: PrintOptions;
  layout: Layout;
  pages: Page[];
  // The page on which each file starts, counted from 0.
  starts: number[];
};

const simple = /^[ -~]*$/;

/** The places where a long line continues, preferably between two words. */
export function wrapLine(text: string, columns: number) {
  const all = { from: 0, to: text.length, indent: 0 };
  if (text.length <= columns && simple.test(text)) return [all];
  const start = text.length - text.trimStart().length;
  const hanging = Math.min(start + 2, Math.floor(columns / 2));
  const parts: (typeof all)[] = [];
  let from = 0;
  while (from < text.length || !parts.length) {
    const indent = parts.length ? hanging : 0;
    const room = columns - indent;
    let to = from;
    let used = 0;
    while (to < text.length) {
      const character = String.fromCodePoint(text.codePointAt(to)!);
      used += characterWidth(character);
      if (used > room && to > from) break;
      to += character.length;
    }
    if (to < text.length)
      for (let at = to; at > from + room / 2 && at > start; at--)
        if (/[\s,;]/.test(text[at - 1])) {
          to = at;
          break;
        }
    parts.push({ from, to, indent });
    from = to;
  }
  return parts;
}

function rowsOf(section: Section, columns: number) {
  const rows: Row[] = [];
  const extra = (kind: Row["kind"], block: number) =>
    rows.push({ kind, block, line: 0, from: 0, to: 0, indent: 0 });
  section.blocks.forEach(({ label, lines }, block) => {
    if (block) extra("gap", block);
    if (label) extra("label", block);
    lines.forEach((text, line) => {
      for (const part of wrapLine(text, columns))
        rows.push({ kind: "line", block, line, ...part });
    });
  });
  return rows;
}

/** `charWidth` is the width of a character of the font at a size of 1. */
export function planPages(
  sections: Section[],
  options: PrintOptions,
  charWidth: number,
): Plan {
  const paper = paperSizes[options.paper];
  const [width, height] = options.landscape
    ? [paper.height, paper.width]
    : [paper.width, paper.height];
  const lineHeight = options.textSize * 1.5;
  const framed = options.border || options.design !== "simple";
  const padding = framed ? { x: 10, y: 8 } : { x: 0, y: 4 };
  const titleHeight =
    options.fileNames || options.design === "window"
      ? titleHeights[options.design]
      : 0;
  const top = margin.top + (options.header ? headerHeight : 0);
  const bottom = margin.bottom + (options.pageNumbers ? footerHeight : 0);
  const room = height - top - bottom;
  const frame = titleHeight + 2 * padding.y;
  const character = options.textSize * charWidth;

  const pages: Page[] = [];
  if (options.titlePage) pages.push({ kind: "title", height });
  if (options.contents && sections.length > 1) {
    const all = sections.map((_, i) => i);
    let space = Math.floor((room - contentsTitle) / contentsLine);
    while (all.length) {
      pages.push({ kind: "contents", height, sections: all.splice(0, space) });
      space = Math.floor(room / contentsLine);
    }
  }

  const starts: number[] = [];
  const numberWidths: number[] = [];
  let segments: Segment[] = [];
  let left = 0;
  const startPage = () => {
    segments = [];
    left = room;
    pages.push({ kind: "code", height, segments });
  };
  sections.forEach((section, index) => {
    const longest = Math.max(
      1,
      ...section.blocks.map(({ kind, lines }) =>
        kind === "code" ? lines.length : 0,
      ),
    );
    const numberWidth = options.lineNumbers
      ? Math.max(2, String(longest).length) * character + numberGap
      : 0;
    numberWidths.push(numberWidth);
    // Half a point is left for browsers that round the widths of letters.
    const columns = Math.floor(
      (width - 2 * margin.x - 2 * padding.x - numberWidth - 0.5) / character,
    );
    const rows = rowsOf(section, columns);
    let next = 0;
    while (next < rows.length) {
      const first = next === 0;
      if (segments.length) left -= segmentGap;
      const least = frame + Math.min(5, rows.length) * lineHeight;
      if (!pages.length || pages.at(-1)!.kind !== "code") startPage();
      else if (segments.length && (options.newPages || !first || left < least))
        startPage();
      while (rows[next].kind === "gap") next++;
      const fitting = Math.floor((left - frame) / lineHeight + 1e-6);
      let end = Math.min(rows.length, next + Math.max(1, fitting));
      // A label stays with what it names.
      if (
        end > next + 1 &&
        rows[end - 1].kind === "label" &&
        rows[end]?.kind === "line"
      )
        end--;
      const taken = rows.slice(next, end);
      if (first) starts.push(pages.length - 1);
      const size = frame + taken.length * lineHeight;
      segments.push({ section: index, first, rows: taken, height: size });
      left -= size;
      next = end;
    }
  });

  // A picture ends where its code does. Paper always has its full height.
  const last = pages.at(-1);
  if (options.format === "image" && last?.kind === "code")
    last.height = Math.ceil(height - Math.max(0, left));

  return {
    sections,
    options,
    layout: { width, height, lineHeight, numberWidths, titleHeight, padding },
    pages,
    starts,
  };
}
