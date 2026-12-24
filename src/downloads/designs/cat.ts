import { plain } from "../../loading/grid.ts";
import { code, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const steps = ["/|    |\\", "|\\    /|", "\\|    |/", "|/    \\|"];

// A cat runs after a ball of yarn, which unrolls across the picture.
export const cat: Design = {
  rows: 9,
  create(grid, random) {
    const { columns, rows } = grid;
    const phase = random() * 6;
    return (time, progress) => {
      const ball = 14 + progress * (columns - 18);
      for (let column = 0; column < columns; column++) {
        const slack = Math.sin(column * 0.7 + phase) > 0 ? "~" : "-";
        if (column < ball) grid.put(column, rows - 1, 0.5, code(slack));
        else if (column % 2) grid.put(column, rows - 1, 0.2, code("."));
      }
      // It pushes the ball with its nose, waits a little and pushes again.
      const beat = (time * 0.8) % 1;
      const away = Math.sin(beat * Math.PI) * 2;
      const roll = Math.floor(time * 7) % 4;
      const jump = beat > 0.15 && beat < 0.5 ? 1 : 0;
      const yarn = Math.floor(ball + away - 1);
      write(grid, yarn, rows - 3 - jump, " __", 0.75);
      write(grid, yarn, rows - 2 - jump, `(${"/-\\|"[roll]}@)`, 1);

      const x = Math.floor(ball) - 14;
      const top = rows - 5;
      const wag = Math.sin(time * 3 + phase) > 0;
      const eyes = time % 3.7 < 0.18 ? "-.-" : jump ? "O.O" : "o.o";
      write(grid, x, top - 1, wag ? "  )" : "(", 0.75);
      write(grid, x, top, wag ? " (" : " )", 0.75);
      write(grid, x + 6, top, "/\\_/\\", 0.85);
      write(grid, x, top + 1, " \\____(     )", 0.85);
      write(grid, x + 8, top + 1, eyes, 1, plain);
      write(grid, x, top + 2, "  (     > ^ <", 0.8);
      write(grid, x + 2, top + 3, steps[Math.floor(time * 8) % 4], 0.75);
    };
  },
};
