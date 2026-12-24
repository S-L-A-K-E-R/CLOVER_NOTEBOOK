import { plain } from "../../loading/grid.ts";
import { code, write } from "../brush.ts";
import type { Design } from "../designs.ts";

const mother = ["   _", "__(o)>", "\\___)"];
const duckling = [" (o>", "\\_)"];

// A duck leads her ducklings across a pond. The last one keeps falling behind
// and has to hurry.
export const ducks: Design = {
  rows: 9,
  create(grid, random) {
    const { columns, rows } = grid;
    const phase = random() * 6;
    const water = rows - 3;
    return (time, progress) => {
      const front = 1 + progress * (columns - 8);
      for (let row = water; row < rows; row++)
        for (let column = 0; column < columns; column++) {
          const wave = Math.sin(
            column * 0.45 - time * 2.2 + row * 1.9 + phase * row,
          );
          const crossed = column < front ? 0.25 : 0;
          if (wave > -0.35 || row === water)
            grid.put(
              column,
              row,
              0.2 + crossed + 0.15 * Math.max(0, wave),
              code(wave > 0.2 ? "~" : "-"),
            );
        }
      const swim = (
        shape: string[],
        x: number,
        beat: number,
        light: number,
      ) => {
        const dip = Math.sin(time * 2.6 + beat) > 0.75 ? 1 : 0;
        const top = water - shape.length + 1 + dip;
        // The water is in front of whatever has dipped below it.
        shape.forEach((line, i) => {
          if (top + i <= water)
            write(
              grid,
              Math.floor(x),
              top + i,
              line,
              light,
              i ? undefined : plain,
            );
        });
      };
      const late = Math.max(0, Math.sin(time * 0.9 + phase)) ** 2 * 6;
      const hurry = late > 0.5 ? time * 6 : 0;
      swim(duckling, front - 17 - late, 5 + hurry, 0.8);
      swim(duckling, front - 11.5, 3, 0.8);
      swim(duckling, front - 6, 1.5, 0.8);
      swim(mother, front, 0, 0.95);
      const calling = (time + phase) % 4.5;
      if (calling < 1)
        write(
          grid,
          Math.floor(front) + 1,
          2,
          "quack!",
          1 - calling * 0.6,
          plain,
        );
    };
  },
};
