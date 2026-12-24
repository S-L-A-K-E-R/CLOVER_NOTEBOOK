import { plain } from "../../loading/grid.ts";
import { band, clamp, smooth } from "../../loading/math.ts";
import { code, rowAt, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const shell = 7.5;

// A snail does its best. Now and then it gets shy and hides in its shell.
export const snail: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const ground = height - aspect;
    const start = random() * 3;
    function blob(x: number, y: number, wide: number, high: number) {
      for (let row = rowAt(grid, y - high); row <= rowAt(grid, y + high); row++)
        for (let column = Math.floor(x - wide); column <= x + wide; column++) {
          const dx = (column + 0.5 - x) / wide;
          const dy = ((row + 0.5) * aspect - y) / high;
          const depth = 1 - dx * dx - dy * dy;
          if (depth > 0)
            grid.put(column, row, clamp(0.3 + depth * 0.4 - dy * 0.2));
        }
    }
    return (time, progress) => {
      const x = shell + 2 + progress * (columns - shell * 2 - 12);
      // Its trail glitters.
      for (let column = 0; column < columns; column++) {
        const done = column < x;
        const shine = band(column - ((time * 26) % (columns * 1.3)), 4);
        grid.put(
          column,
          rows - 1,
          done ? 0.45 + 0.55 * shine : 0.2,
          code(done ? (shine > 0.4 ? "*" : "=") : "-"),
        );
      }
      const beat = (time + start) % 7;
      const out = 1 - smooth(4.6, 4.9, beat) * (1 - smooth(5.9, 6.7, beat));
      const stretch = Math.sin(time * 3) * 0.8 * out;
      blob(x + 1, ground - 1.6, shell + 0.5 + (5 + stretch) * out, 2.4);
      const head = x + shell + (5 + stretch) * out - 1;
      if (out > 0.25) {
        const y = ground - 2 - 3.4 * out;
        blob(head, y, 2.8, 3.2);
        const row = rowAt(grid, y);
        const column = Math.floor(head);
        if (out > 0.8) {
          write(grid, column, row - 2, "\\ /", 0.7);
          const eyes = time % 3.1 < 0.15 ? "- -" : "o o";
          write(grid, column, row - 3, eyes, 1, plain);
        }
        write(grid, column + 1, row, "v", 1, plain);
      }
      const middle = ground - shell - 1;
      for (let row = 0; row < rows - 1; row++)
        for (
          let column = Math.floor(x - shell);
          column <= x + shell;
          column++
        ) {
          const dx = column + 0.5 - x;
          const dy = (row + 0.5) * aspect - middle;
          const distance = Math.hypot(dx, dy);
          if (distance > shell) continue;
          // The groove of a spiral.
          const turn = distance / 3.1 - Math.atan2(dy, dx) / (Math.PI * 2);
          const groove = Math.abs((turn - Math.floor(turn)) * 2 - 1);
          const light = 0.12 + 0.75 * smooth(0.15, 0.75, 1 - groove);
          grid.put(column, row, clamp(light - (dy / shell) * 0.15));
        }
      if (out < 0.2)
        write(grid, Math.floor(x + shell) + 1, rows - 6, "...?", 0.8, plain);
    };
  },
};
