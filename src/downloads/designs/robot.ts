import { plain } from "../../loading/grid.ts";
import { code, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const most = 7;

// A small robot carries the files. The pile on its arms grows with every one,
// and so does the danger.
export const robot: Design = {
  rows: 10,
  create(grid, random) {
    const { columns, rows } = grid;
    const phase = random() * 6;
    return (time, progress) => {
      const x = Math.floor(progress * (columns - 15));
      for (let column = 0; column < columns; column++) {
        const done = column < x + 3;
        grid.put(column, rows - 1, done ? 0.5 : 0.2, code(done ? "=" : "-"));
      }
      const files = progress * most;
      const pile = Math.ceil(files);
      const swing = Math.sin(time * 2.4 + phase);
      for (let i = 0; i < pile; i++) {
        // High files lean the most.
        const lean = Math.round(swing * (i / most) ** 1.5 * 4);
        const newest = i === pile - 1 && progress < 1;
        write(
          grid,
          x + 6 + lean,
          rows - 3 - i,
          i % 2 ? "[:::]" : "[===]",
          newest ? 1 : 0.6 + 0.1 * (i % 3),
        );
      }
      const worried = pile > 4 && Math.abs(swing) > 0.6;
      const eyes = worried ? "O_O" : time % 2.7 < 0.15 ? "-_-" : "o_o";
      const walk = Math.floor(time * 6) % 2;
      write(grid, x + 2, rows - 6, time % 1 < 0.5 ? "*" : "o", 1);
      write(grid, x + 2, rows - 5, "|", 0.6);
      write(grid, x, rows - 4, "[   ]", 0.9);
      write(grid, x + 1, rows - 4, eyes, 1, plain);
      write(grid, x, rows - 3, "/|#|\\", 0.85);
      write(grid, x + 5, rows - 2, "\\_____/", 0.7);
      write(grid, x + 1, rows - 2, walk ? "/ \\" : "|/", 0.8);
      if (worried) write(grid, x - 1, rows - 4, "'", 1, plain);
    };
  },
};
