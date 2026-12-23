import { noiseAt } from "../../loading/math.ts";
import { code, drawLeaf } from "../brush.ts";
import type { Design } from "../designs.ts";

// Water rises, and a clover floats on its waves.
export const pond: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const phase = random() * 6;
    const place = 0.3 + random() * 0.4;
    const seed = Math.floor(random() * 1000);
    const drift = random() < 0.5 ? 1 : -1;
    return (time, progress) => {
      const level = height * (1 - 0.12 - 0.42 * progress);
      const surface = (x: number) =>
        level +
        Math.sin(x * 0.2 + time * 2 * drift + phase) * 1.7 +
        Math.sin(x * 0.09 - time * 1.3) * 1.2;
      for (let column = 0; column < columns; column++) {
        const top = surface(column);
        for (let row = 0; row < rows; row++) {
          const depth = (row + 0.5) * aspect - top;
          if (depth < 0) continue;
          const glint =
            Math.sin(column * 0.35 + time * 1.8 * drift + row * 1.1) *
            Math.sin(column * 0.13 - time + row * 0.6);
          grid.put(
            column,
            row,
            depth < aspect ? 0.8 : 0.24 + 0.3 * Math.max(0, glint),
            depth < aspect ? code("~") : 0,
          );
        }
      }
      for (let i = 0; i < columns / 7; i++) {
        const age = (time * 0.35 + noiseAt(seed + i)) % 1;
        const x = Math.floor(noiseAt(seed + i * 5) * columns);
        const y = height - age * (height - level);
        if (y > surface(x) + aspect)
          grid.put(
            x,
            Math.floor(y / aspect),
            0.85,
            code(age > 0.5 ? "o" : "."),
          );
      }
      const x = columns * (place + Math.sin(time * 0.35) * 0.12);
      drawLeaf(grid, {
        x,
        y: surface(x) - 2.5,
        radius: 7.5,
        turn: phase + (surface(x + 2) - surface(x - 2)) * 0.3 + time * 0.15,
        hearts: 4,
        shade: 1.15,
      });
    };
  },
};
