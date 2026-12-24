import { code } from "../downloads/brush.ts";
import type { Grid } from "../loading/grid.ts";
import { clamp, noiseAt, smooth, type Random } from "../loading/math.ts";

// What several scenes draw. Positions are in the unit of the grid: the width
// of one character, in both directions.

/** Tufts of grass along the bottom that lean in a slow wind. */
export function drawGrass(grid: Grid, time: number, seed: number) {
  const { columns, rows } = grid;
  for (let column = 0; column < columns; column++) {
    // Tufts with bare ground between them.
    const tuft = Math.sin(column * 0.21 + seed) + Math.sin(column * 0.083);
    const blade = noiseAt(column + seed * 31);
    if (blade > 0.5 + tuft * 0.3) continue;
    const grown = smooth(0, 1, time / 4 - noiseAt(column * 7 + seed));
    if (!grown) continue;
    const wind =
      Math.sin(time * 0.7 - column * 0.11) +
      (noiseAt(column * 3 + seed) - 0.5) * 0.9;
    const shape = code(wind > 0.55 ? "/" : wind < -0.55 ? "\\" : "|");
    const light = (0.35 + blade * 0.4 + 0.12 * wind) * grown;
    grid.put(column, rows - 1, light, blade < 0.12 ? code(",") : shape);
    if (blade > 0.3 && tuft > 0.7)
      grid.put(column, rows - 2, light * 0.7, code(wind > 0 ? "'" : "`"));
  }
}

/** Specks of pollen that rise slowly and glint now and then. */
export function createPollen({ columns, rows, height }: Grid, random: Random) {
  const count = Math.round(clamp((columns * rows) / 200, 3, 26));
  const specks = Array.from({ length: count }, () => ({
    x: random() * columns,
    start: random(),
    speed: 0.45 + random() * 0.5,
    phase: random() * 6.28,
  }));
  return (grid: Grid, time: number) => {
    for (const { x, start, speed, phase } of specks) {
      const way = (start + (time * speed) / height) % 1;
      const light =
        smooth(0, 0.2, way) *
        (1 - smooth(0.7, 1, way)) *
        smooth(0, 3, time) *
        (0.35 + 0.45 * Math.max(0, Math.sin(time * 0.8 + phase)) ** 3);
      const column = Math.floor(x + Math.sin(time * 0.3 + phase) * 4);
      putBehind(
        grid,
        column,
        Math.floor((1 - way) * rows),
        light,
        light > 0.6 ? "+" : ".",
      );
    }
  };
}

/** Draws a character only where nothing is yet. */
export function putBehind(
  grid: Grid,
  column: number,
  row: number,
  light: number,
  character: string,
) {
  if (column < 0 || column >= grid.columns || row < 0 || row >= grid.rows)
    return;
  if (grid.light[row * grid.columns + column] > light) return;
  grid.put(column, row, light, code(character));
}
