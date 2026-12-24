import { plain } from "../../loading/grid.ts";
import { clamp } from "../../loading/math.ts";
import { code, drawLeaf, write } from "../brush.ts";
import type { Design } from "../designs.ts";

// A bunny hops from clover to clover, and none is left behind it.
export const bunny: Design = {
  rows: 10,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const count = Math.max(2, Math.round(columns / 9));
    const clovers = Array.from({ length: count }, (_, i) => ({
      x: ((i + 0.8) / count) * columns,
      turn: random() * 6,
      hearts: random() < 0.3 ? 4 : 3,
    }));
    return (time, progress) => {
      const x = Math.floor(progress * (columns - 9));
      const nose = x + 7;
      for (let column = 0; column < columns; column++)
        grid.put(
          column,
          rows - 1,
          column < nose ? 0.5 : 0.2,
          code(column < nose ? "=" : "-"),
        );
      for (const { x, turn, hearts } of clovers)
        if (x > nose)
          drawLeaf(grid, {
            x,
            y: height - aspect - 3.4,
            radius: 3.4 * clamp((x - nose) / 3),
            turn: turn + Math.sin(time * 1.5 + x) * 0.2,
            hearts,
            shade: 0.85,
          });
      // Two hops, then a short rest to chew.
      const beat = (time * 1.7) % 3;
      const hop = beat < 2 ? Math.sin((beat % 1) * Math.PI) : 0;
      const falling = beat < 2 && beat % 1 > 0.5;
      const top = rows - 4 - Math.round(hop * 3);
      const chewing = beat >= 2 && time % 0.3 < 0.15;
      const face = hop > 0.3 ? "^.^" : chewing ? "-.-" : "-o-";
      write(grid, x + 1, top, falling ? "||||" : "(\\(\\", 0.85);
      write(grid, x + 1, top + 1, `( ${face})`, 0.9, plain);
      write(grid, x, top + 2, hop > 0.3 ? "o( _/ _/" : 'o(")(")', 0.85);
    };
  },
};
