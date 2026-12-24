import type { Entry } from "../runtime/useRunner.ts";
import { characterAt, type Grid } from "../loading/grid.ts";
import { clamp, noiseAt, smooth } from "../loading/math.ts";

// Where the picture may be, so that it never gets in the way of the text.

/** How many characters the longest line of the terminal takes at most. */
export function longestLine(log: readonly Entry[]) {
  let longest = 0;
  let length = 0;
  for (const { kind, text } of log) {
    // Output and input continue the line. Messages have lines of their own,
    // and commands start with a mark.
    if (kind !== "out" && kind !== "in") length = kind === "cmd" ? 2 : 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code === 10) length = 0;
      else if (code === 9) length += 8;
      // Other scripts and symbols can be twice as wide.
      else length += code < 0x250 ? 1 : 2;
      if (length > longest) longest = length;
    }
    if (kind !== "out" && kind !== "in") length = 0;
  }
  return longest;
}

// With output, the picture keeps to the right side.
const sideColumns = 58;
const leastColumns = 20;
const gap = 5;

/**
 * The first column the picture may use beside text that ends at column `text`.
 * It is `columns` when there is not enough room.
 */
export function pictureStart(columns: number, text: number) {
  if (text <= 0) return 0;
  const start = Math.max(text + gap, columns - sideColumns);
  return columns - start < leastColumns ? columns : Math.ceil(start);
}

/** The most light a cell gets. The picture must stay behind the text. */
const softness = 0.56;

/**
 * Makes a scene soft, keeps it away from the text and dissolves it. `start` is
 * the first column it may use, and `shown` goes from 0 to 1.
 */
export function soften(grid: Grid, start: number, shown: number) {
  const { columns, light, glyph } = grid;
  for (let i = 0; i < light.length; i++) {
    if (!light[i]) continue;
    const column = i % columns;
    const row = (i / columns) | 0;
    // Its edge is loose, so that it does not look cut off.
    let left = smooth(start - 1, start + 9, column);
    if (start <= 0)
      // Fainter toward the left, and gone around the word "Ready".
      left =
        (0.55 + 0.45 * smooth(0.3, 0.8, column / columns)) *
        smooth(0.8, 1.5, Math.hypot(column / 26, row / 4));
    left *= smooth(0, 0.25, clamp(shown) * 1.25 - noiseAt(i));
    // The character keeps the shape of the scene. Only its color is faint.
    glyph[i] = characterAt(grid, i);
    light[i] *= softness * left;
  }
}
