import { plain } from "../../loading/grid.ts";
import { clamp, noiseAt } from "../../loading/math.ts";
import { code, drawLeaf, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const half = 6;

// Visitors from far away collect our clovers, one by one.
export const ufo: Design = {
  rows: 11,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const seed = Math.floor(random() * 1000);
    const count = Math.max(2, Math.round(columns / 9));
    const clovers = Array.from({ length: count }, (_, i) => ({
      x: half + ((i + 0.7) / count) * (columns - half * 2 - 1),
      turn: random() * 6,
      hearts: random() < 0.3 ? 4 : 3,
    }));
    return (time, progress) => {
      const x = half + progress * (columns - half * 2 - 1);
      for (let i = 0; i < columns / 5; i++) {
        const light = 0.25 + 0.3 * Math.sin(time * 2 + i * 2.4);
        const column = Math.floor(noiseAt(seed + i) * columns);
        const row = Math.floor(noiseAt(seed + i * 7) * (rows - 5));
        grid.put(column, row, Math.max(0, light), code(i % 3 ? "." : "+"));
      }
      for (let column = 0; column < columns; column++)
        grid.put(
          column,
          rows - 1,
          column < x ? 0.5 : 0.2,
          code(column < x ? "=" : "-"),
        );
      const hover = Math.sin(time * 2) > 0.3 ? 1 : 0;
      for (let row = hover + 3; row < rows - 1; row++) {
        const wide = 1.5 + (row - hover - 3) * 0.55;
        for (let column = Math.ceil(x - wide); column <= x + wide; column++) {
          const ring = (row + time * 7) % 3 < 1;
          grid.put(column, row, ring ? 0.42 : 0.2, code(ring ? "-" : ":"));
        }
      }
      for (const { x: place, turn, hearts } of clovers) {
        // Ahead it stands on the ground. In the beam it rises and shrinks.
        const lifted = clamp((x - place + 3.5) / 5);
        if (lifted === 1) continue;
        drawLeaf(grid, {
          x: place + (x - place) * lifted,
          y: height - aspect - 3.6 - lifted * (height - aspect * 5 - 3.6),
          radius: 3.6 * (1 - lifted * 0.6),
          turn: turn + lifted * 5 + Math.sin(time * 1.5 + place) * 0.2,
          hearts,
          shade: 0.85 + lifted * 0.4,
        });
      }
      const left = Math.floor(x) - half;
      write(grid, left + 3, hover, ".-----.", 0.7);
      write(grid, left, hover + 1, "__/       \\__", 0.85);
      const eyes = time % 2.9 < 0.15 ? "-_-" : "o_o";
      write(grid, left + 5, hover + 1, eyes, 1, plain);
      write(grid, left, hover + 2, "(___________)", 0.8);
      for (let i = 0; i < 4; i++)
        if (Math.floor(time * 5) % 4 === i)
          write(grid, left + 2 + i * 3 - (i > 1 ? 1 : 0), hover + 2, "O", 1);
    };
  },
};
