import { marked } from "marked";
import type { Cell } from "./model.ts";

// Look only at top-level Markdown headings. A # in a code fence or quote
// is not a chapter boundary. The first heading names a multi-heading cell.
const depths = new WeakMap<Cell, number>();
function depth(cell: Cell) {
  if (cell.kind !== "markdown") return 0;
  const cached = depths.get(cell);
  if (cached !== undefined) return cached;
  for (const token of marked.lexer(cell.source)) {
    if (token.type === "heading") {
      depths.set(cell, token.depth);
      return token.depth as number;
    }
  }
  depths.set(cell, 0);
  return 0;
}

export function chapters(cells: Cell[], closed: ReadonlySet<string>) {
  const stack: { index: number; level: number }[] = [];
  // Exclusive end of each heading's section, in physical notebook order.
  const ends = new Map<number, number>();
  const parents = new Map<string, string[]>();
  cells.forEach((cell, index) => {
    const level = depth(cell);
    if (level)
      while (stack.length && stack.at(-1)!.level >= level)
        ends.set(stack.pop()!.index, index);
    const hiddenBy = stack
      .map((h) => cells[h.index].id)
      .filter((id) => closed.has(id));
    if (hiddenBy.length) parents.set(cell.id, hiddenBy);
    if (level) stack.push({ level, index });
  });
  for (const h of stack) ends.set(h.index, cells.length);
  return { ends, parents };
}
