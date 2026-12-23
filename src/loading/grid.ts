// The characters a scene draws on. Scenes only say how bright a cell is, and
// optionally which character it shows. src/loading/painter.ts gives it color.

// From the lightest to the densest character.
const ramp = " .,:;-~=+*oxX#%@";

/** The colors of the theme a cell can have. */
export const green = 0;
export const plain = 1;

export type Grid = ReturnType<typeof createGrid>;

/** `aspect` is how much taller than wide one character is. */
export function createGrid(columns: number, rows: number, aspect: number) {
  const size = columns * rows;
  // Brightness from 0 to 1, character code (0 follows the brightness), color.
  const light = new Float32Array(size);
  const glyph = new Uint8Array(size);
  const tone = new Uint8Array(size);
  return {
    columns,
    rows,
    aspect,
    // The height in the unit scenes measure in: the width of one character.
    height: rows * aspect,
    light,
    glyph,
    tone,
    clear() {
      light.fill(0);
      glyph.fill(0);
      tone.fill(green);
    },
    /** Covers a cell. What was there before is gone. */
    put(column: number, row: number, value: number, code = 0, color = green) {
      if (column < 0 || row < 0 || column >= columns || row >= rows) return;
      const i = row * columns + column;
      light[i] = value;
      glyph[i] = code;
      tone[i] = color;
    },
    /** Adds light to what a cell already shows. */
    shine(i: number, amount: number) {
      if (light[i] > 0) light[i] = Math.min(1, light[i] + amount);
    },
  };
}

/** The character code a cell shows. */
export function characterAt({ light, glyph }: Grid, i: number) {
  if (light[i] <= 0.02) return 32;
  if (glyph[i]) return glyph[i];
  const step = Math.min(ramp.length - 1, (1 + light[i] * ramp.length) | 0);
  return ramp.charCodeAt(step);
}
