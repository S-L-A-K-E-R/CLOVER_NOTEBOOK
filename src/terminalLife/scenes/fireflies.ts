import { rowAt } from "../../downloads/brush.ts";
import { clamp, smooth } from "../../loading/math.ts";
import { drawGrass, putBehind } from "../nature.ts";
import type { LifeScene } from "../scenes.ts";

// Reeds stand on the right, and fireflies wander over the grass. Each one
// lights up slowly and goes out again.
export const fireflies: LifeScene = {
  seconds: 60,
  still: 21,
  create(grid, random) {
    const { columns, rows, height, aspect } = grid;
    const count = Math.round(clamp((columns * rows) / 170, 4, 24));
    const flies = Array.from({ length: count }, (_, i) => ({
      // Every third one stays near the reeds.
      x: i % 3 ? random() * columns : columns - random() * 46,
      y: height * (0.15 + random() * 0.65),
      wide: 5 + random() * 8,
      phase: random() * 6.28,
      pace: 0.1 + random() * 0.1,
      blink: 0.35 + random() * 0.3,
    }));
    const reeds = Array.from({ length: 9 }, () => ({
      x: columns - 4 - random() * 34,
      tall: Math.min(height, 46) * (0.3 + random() * 0.42),
      start: 1 + random() * 8,
      lean: (random() - 0.6) * 6,
      ear: random() < 0.6,
    }));
    const seed = Math.floor(random() * 500);

    return (time) => {
      drawGrass(grid, time, seed);
      for (const { x, tall, start, lean, ear } of reeds) {
        const grown = smooth(0, 10, time - start);
        const sway = lean + Math.sin(time * 0.5 - x * 0.06) * 1.6;
        const strokes = Math.floor((tall * grown) / aspect);
        for (let i = 0; i < strokes; i++) {
          const up = (i * aspect) / tall;
          const slope = sway * up * 2 * (aspect / tall);
          putBehind(
            grid,
            Math.floor(x + sway * up * up),
            rows - 1 - i,
            0.34 + 0.22 * up,
            ear && i >= strokes - 2
              ? "#"
              : slope > 0.45
                ? "/"
                : slope < -0.45
                  ? "\\"
                  : "|",
          );
        }
      }
      for (const { x, y, wide, phase, pace, blink } of flies) {
        const glow =
          Math.max(0, Math.sin(time * blink + phase)) ** 2 * smooth(0, 5, time);
        if (glow < 0.06) continue;
        const column = Math.floor(
          x + Math.sin(time * pace * 2 + phase) * wide + Math.sin(time * pace),
        );
        const row = rowAt(
          grid,
          y + Math.sin(time * pace * 3 + phase * 2) * height * 0.08,
        );
        putBehind(
          grid,
          column,
          row,
          0.25 + glow * 0.75,
          glow > 0.7 ? "*" : glow > 0.3 ? "+" : ".",
        );
        // A faint halo while it shines.
        if (glow > 0.45)
          for (const [dx, dy] of [
            [-2, 0],
            [2, 0],
            [0, -1],
            [0, 1],
          ])
            putBehind(grid, column + dx, row + dy, (glow - 0.3) * 0.5, ".");
      }
    };
  },
};
