import type { Grid } from "../loading/grid.ts";
import { heartDepth } from "../loading/leaf.ts";
import { clamp } from "../loading/math.ts";

// What several designs draw. Positions are in the unit of the grid: the width
// of one character, in both directions.

export const code = (character: string) => character.charCodeAt(0);

/** The row that shows a height. */
export const rowAt = ({ aspect }: Grid, y: number) => Math.floor(y / aspect);

type Leaf = {
  x: number;
  y: number;
  radius: number;
  turn: number;
  hearts: number;
  shade?: number;
};

export function drawLeaf(
  grid: Grid,
  { x, y, radius, turn, hearts, shade = 1 }: Leaf,
) {
  if (radius < 0.6) return;
  // Without the marks and folds of the large leaves on the loading screen, which
  // would only be noise at this size.
  const part = (Math.PI * 2) / hearts;
  const cos = Math.cos(turn) / radius;
  const sin = Math.sin(turn) / radius;
  const last = Math.ceil(x + radius) + 1;
  for (let row = rowAt(grid, y - radius); row <= rowAt(grid, y + radius); row++)
    for (let column = Math.floor(x - radius) - 1; column <= last; column++) {
      const dx = column + 0.5 - x;
      const dy = (row + 0.5) * grid.aspect - y;
      const along = dx * cos + dy * sin;
      const across = dy * cos - dx * sin;
      const distance = Math.hypot(along, across);
      if (distance > 1.1) continue;
      const own = Math.atan2(across, along);
      const angle = own - Math.round(own / part) * part;
      const depth = heartDepth(
        distance * Math.cos(angle),
        distance * Math.sin(angle),
      );
      if (depth > 0.13)
        grid.put(
          column,
          row,
          clamp((0.3 + 0.6 * distance ** 1.5 - (dy / radius) * 0.14) * shade),
        );
      // Hides what is right behind, so that the hearts stay apart.
      else if (depth > -0.25) grid.put(column, row, 0);
    }
}

export function write(
  grid: Grid,
  column: number,
  row: number,
  text: string,
  light: number,
  color?: number,
) {
  for (let i = 0; i < text.length; i++)
    if (text[i] !== " ")
      grid.put(column + i, row, light, text.charCodeAt(i), color);
}
