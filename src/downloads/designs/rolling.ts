import { band, noiseAt } from "../../loading/math.ts";
import { code, drawLeaf } from "../brush.ts";
import type { Design } from "../designs.ts";

// A lucky clover rolls along a track, and sparks fly off behind it.
export const rolling: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const radius = (height - aspect) / 2;
    const start = random() * 6;
    const seed = Math.floor(random() * 1000);
    return (time, progress) => {
      const x = radius + progress * (columns - radius * 2);
      for (let column = 0; column < columns; column++) {
        const done = column < x;
        const shine = band(column - ((time * 30) % (columns * 1.3)), 4);
        grid.put(
          column,
          rows - 1,
          done ? 0.5 + 0.5 * shine : 0.2,
          code(done ? "=" : "-"),
        );
      }
      for (let i = 0; i < 26; i++) {
        const age = (time * 0.7 + noiseAt(seed + i)) % 1;
        const from = x - radius * 0.6 - age * (6 + 26 * noiseAt(seed + i * 7));
        const row = noiseAt(seed + i * 13) * (rows - 1) + age * 1.5;
        if (row < rows - 1)
          grid.put(
            Math.floor(from),
            Math.floor(row),
            (1 - age) * 0.95,
            code("*+:."[Math.floor(age * 4)]),
          );
      }
      drawLeaf(grid, {
        x,
        y: radius,
        radius,
        // It also turns in place, because files can take a while.
        turn: start + x / radius + time * 1.1,
        hearts: 4,
        shade: 1.1,
      });
    };
  },
};
