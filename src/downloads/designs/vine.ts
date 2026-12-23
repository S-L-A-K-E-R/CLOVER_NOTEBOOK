import { band, clamp, unfold } from "../../loading/math.ts";
import { code, drawLeaf, rowAt } from "../brush.ts";
import type { Design } from "../designs.ts";

// A stem grows from left to right and opens a leaf wherever it has been.
export const vine: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, height } = grid;
    const phase = random() * 6;
    const stemAt = (x: number, time: number) =>
      height * (0.5 + 0.07 * Math.sin(x * 0.16 + phase + time * 0.5));
    const count = Math.max(2, Math.round(columns / 11));
    const leaves = Array.from({ length: count }, (_, i) => ({
      x: ((i + 0.5 + (random() - 0.5) * 0.3) / count) * columns,
      side: i % 2 ? 1 : -1,
      radius: height * (0.23 + random() * 0.03),
      hearts: random() < 0.5 ? 4 : 3,
      turn: random() * 6,
    }));
    return (time, progress) => {
      const tip = progress * columns;
      for (let column = 0; column < columns; column++) {
        const row = rowAt(grid, stemAt(column, time));
        if (column > tip) {
          if (column % 2) grid.put(column, row, 0.22, code("."));
          continue;
        }
        const slope = stemAt(column + 1, time) - stemAt(column - 1, time);
        const stroke = slope > 0.35 ? "\\" : slope < -0.35 ? "/" : "-";
        const shine = band(column - ((time * 22) % (columns * 1.4)), 5);
        grid.put(column, row, 0.5 + 0.5 * shine, code(stroke));
      }
      for (const { x, side, radius, hearts, turn } of leaves) {
        const open = unfold((tip - x) / 10);
        const shine = band(x - ((time * 22) % (columns * 1.4)), 6);
        drawLeaf(grid, {
          x: x + 0.5,
          y: stemAt(x, time) + side * radius * 0.9,
          radius: radius * open,
          turn: turn + (1 - clamp(open)) * 2 + Math.sin(time + turn) * 0.15,
          hearts,
          shade: 1.05 + 0.6 * shine,
        });
      }
      if (progress < 1)
        grid.put(
          Math.floor(tip),
          rowAt(grid, stemAt(tip, time)),
          1,
          code(time % 0.6 < 0.3 ? "*" : "+"),
        );
    };
  },
};
