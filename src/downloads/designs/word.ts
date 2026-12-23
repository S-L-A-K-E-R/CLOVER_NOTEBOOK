import { band, clamp, noiseAt } from "../../loading/math.ts";
import { code, drawLeaf } from "../brush.ts";
import type { Design } from "../designs.ts";

// The O is a clover.
const letters = [
  " ####  ##          ##  ## ##### ##### ",
  "##     ##          ##  ## ##    ##  ##",
  "##     ##          ##  ## ####  ##### ",
  "##     ##           ####  ##    ## ## ",
  " ####  #####         ##   ##### ##  ##",
];
const width = letters[0].length;
const leaf = 15.5;

// The name of Clover fills with light from left to right.
export const word: Design = {
  rows: 10,
  create(grid, random) {
    const { columns, rows, aspect, height } = grid;
    const left = Math.floor((columns - width) / 2);
    const top = Math.floor((rows - letters.length) / 2);
    const seed = Math.floor(random() * 1000);
    const start = random() * 6;
    return (time, progress) => {
      const reached = progress * (width + 2) - 1;
      const sweep = (time * 26) % (width * 1.7);
      // Sparks around the part that is filled.
      for (let i = 0; i < columns / 5; i++) {
        const age = (time * 0.6 + noiseAt(seed + i)) % 1;
        const round = Math.floor(time * 0.6 + noiseAt(seed + i));
        const x = Math.floor(noiseAt(seed + i * 31 + round * 7) * columns);
        const y = Math.floor(noiseAt(seed + i * 17 + round * 3) * rows);
        const light = Math.sin(age * Math.PI);
        if (x - left < reached)
          grid.put(x, y, light * 0.7, code(light > 0.7 ? "*" : "."));
      }
      letters.forEach((line, row) => {
        for (let i = 0; i < width; i++) {
          if (line[i] !== "#") continue;
          const full = clamp(reached - i);
          const shine = band(i + row - sweep, 3);
          const edge = band(reached - i, 1.5) * (progress < 1 ? 1 : 0);
          grid.put(
            left + i,
            top + row,
            full ? 0.55 + 0.45 * Math.max(shine, edge) : 0.24,
            code(full ? "#" : ":"),
          );
        }
      });
      drawLeaf(grid, {
        x: left + leaf,
        y: (top + letters.length / 2) * aspect,
        radius: Math.min(5.2, height / 2),
        turn: start + time * 0.7,
        hearts: 4,
        shade: reached > leaf ? 1.1 : 0.35,
      });
    };
  },
};
