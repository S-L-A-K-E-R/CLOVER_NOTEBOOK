import { plain } from "../../loading/grid.ts";
import { clamp } from "../../loading/math.ts";
import { code, drawLeaf, rowAt, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const segments = 5;
const size = 3.9;

// A caterpillar crawls along and eats the clovers in its way.
export const caterpillar: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const ground = height - aspect;
    const count = Math.max(3, Math.round(columns / 11));
    const meals = Array.from({ length: count }, (_, i) => ({
      x: ((i + 0.6) / count) * columns,
      turn: random() * 6,
      hearts: random() < 0.3 ? 4 : 3,
    }));
    return (time, progress) => {
      const head = 4 + progress * (columns - 9);
      for (let column = 0; column < columns; column++) {
        const done = column < head;
        grid.put(column, rows - 1, done ? 0.5 : 0.2, code(done ? "=" : "-"));
      }
      for (const { x, turn, hearts } of meals)
        if (x > head + 1)
          drawLeaf(grid, {
            x,
            y: ground - 5,
            radius: 5 * clamp((x - head) / 3),
            turn: turn + Math.sin(time * 1.5 + x) * 0.2,
            hearts,
            shade: 0.8,
          });
      for (let i = segments - 1; i >= 0; i--) {
        const x = head - i * 5.2;
        // The hump travels from the tail to the head.
        const lift = Math.max(0, Math.sin(time * 5 + i * 1.3)) * 4;
        const y = ground - size - (i ? lift : 2);
        for (
          let row = rowAt(grid, y - size);
          row <= rowAt(grid, y + size);
          row++
        )
          for (
            let column = Math.floor(x - size);
            column <= x + size;
            column++
          ) {
            const dx = (column + 0.5 - x) / size;
            const dy = ((row + 0.5) * aspect - y) / size;
            const depth = 1 - dx * dx - dy * dy;
            if (depth > 0)
              grid.put(column, row, clamp(0.35 + depth * 0.5 - dy * 0.3));
          }
        if (i) continue;
        const face = rowAt(grid, y);
        const bite = time % 0.5 < 0.25 ? "<" : "-";
        write(grid, Math.floor(x), face, time % 3 < 0.15 ? "-" : "o", 1, plain);
        write(grid, Math.floor(x) + 2, face, bite, 1, plain);
        write(grid, Math.floor(x), face - 2, "\\/", 0.8);
      }
    };
  },
};
