import { code, drawLeaf, rowAt } from "../../downloads/brush.ts";
import { band, clamp, unfold } from "../../loading/math.ts";
import { createPollen, drawGrass } from "../nature.ts";
import type { LifeScene } from "../scenes.ts";

// A vine creeps in from the right edge and opens its leaves on the way.
export const vine: LifeScene = {
  seconds: 70,
  still: 50,
  create(grid, random) {
    const { columns, height } = grid;
    const room = Math.min(height, 46);
    const length = Math.min(columns * 0.8, 88);
    const phase = random() * 6.28;
    // `far` is how far from the right edge.
    const stemAt = (far: number, time: number) =>
      height -
      room * (0.44 - far * 0.0012) +
      room * 0.1 * Math.sin(far * 0.09 + phase + time * 0.12);
    const radius = clamp(room * 0.17, 2.6, 6);
    const count = Math.max(2, Math.round(length / 10));
    const leaves = Array.from({ length: count }, (_, i) => ({
      far: ((i + 0.6 + random() * 0.3) / count) * length,
      side: i % 2 ? 1 : -1,
      // Young leaves near the tip are smaller.
      radius: radius * (1.05 - (0.45 * i) / count),
      hearts: random() < 0.35 ? 4 : 3,
      turn: random() * 6.28,
    }));
    const pollen = createPollen(grid, random);
    const seed = Math.floor(random() * 500);

    return (time) => {
      drawGrass(grid, time, seed);
      const tip = length * (1 - Math.exp(-time / 20)) * 1.05;
      const light = (time * 6) % 150;
      for (let far = 0; far < Math.min(tip, length); far++) {
        const y = stemAt(far, time);
        const slope = stemAt(far + 1, time) - stemAt(far - 1, time);
        const stroke = slope > 0.35 ? "/" : slope < -0.35 ? "\\" : "-";
        grid.put(
          columns - 1 - far,
          rowAt(grid, y),
          0.42 + 0.4 * band(far - light, 5),
          code(stroke),
        );
      }
      for (const { far, side, radius, hearts, turn } of leaves) {
        const open = clamp((tip - far) / 9);
        if (!open) continue;
        drawLeaf(grid, {
          x: columns - 0.5 - far,
          y: stemAt(far, time) + side * radius * 0.95,
          radius: radius * unfold(open),
          turn: turn + (1 - open) * 1.2 + Math.sin(time * 0.35 + turn) * 0.14,
          hearts,
          shade: 0.92 + 0.5 * band(far - light, 8),
        });
      }
      pollen(grid, time);
    };
  },
};
