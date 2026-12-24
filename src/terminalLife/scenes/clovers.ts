import { drawLeaf, rowAt } from "../../downloads/brush.ts";
import { band, clamp, smooth, unfold } from "../../loading/math.ts";
import { createPollen, drawGrass, putBehind } from "../nature.ts";
import type { LifeScene } from "../scenes.ts";

// Clovers come up one after the other: a few tall ones on the right, and small
// ones here and there in the grass.
export const clovers: LifeScene = {
  seconds: 70,
  still: 40,
  create(grid, random) {
    const { columns, height, aspect } = grid;
    const room = Math.min(height, 46);
    const large = [9, 24, 38].map((fromRight, i) => ({
      x: columns - fromRight + random() * 3,
      radius: clamp(room * 0.2, 3, 7) * (1 - i * 0.14),
      tall: room * ([0.68, 0.5, 0.34][i] + random() * 0.07),
      start: 1 + i * 6,
    }));
    const small = [];
    for (let x = columns - 62; x > 4; x -= 22 + random() * 26)
      small.push({
        x,
        radius: 2.6 + random() * 1.2,
        tall: room * (0.14 + random() * 0.16),
        start: 4 + random() * 24,
      });
    const plants = [...small, ...large.reverse()].map((plant) => ({
      ...plant,
      hearts: random() < 0.35 ? 4 : 3,
      phase: random() * 6.28,
      lean: (random() - 0.5) * 5,
    }));
    const pollen = createPollen(grid, random);
    const seed = Math.floor(random() * 500);
    const ground = height - aspect / 2;

    return (time) => {
      drawGrass(grid, time, seed);
      for (const plant of plants) {
        const { x, radius, tall, start, hearts, phase, lean } = plant;
        const grown = smooth(0, 13, time - start);
        if (!grown) continue;
        const sway = Math.sin(time * 0.45 - x * 0.05) * 1.1 + lean;
        const stemAt = (up: number) => x + sway * up * up;
        const top = ground - tall * grown;
        // Light passes over the leaves from time to time.
        const shine = band((time * 7 + x) % 170, 9);
        drawLeaf(grid, {
          x: stemAt(grown),
          y: top,
          radius: radius * unfold(smooth(5, 16, time - start)),
          turn: phase + sway * 0.05 + Math.sin(time * 0.3 + phase) * 0.12,
          hearts,
          shade: 0.95 + 0.55 * shine,
        });
        // Afterwards, so that it reaches the middle between the hearts.
        for (let y = ground; y > top; y -= aspect) {
          const up = (ground - y) / tall;
          const slope = stemAt(up + 0.1) - stemAt(up - 0.1);
          const stroke = slope > 0.7 ? "/" : slope < -0.7 ? "\\" : "|";
          putBehind(
            grid,
            Math.floor(stemAt(up)),
            rowAt(grid, y),
            0.42 + 0.2 * up,
            stroke,
          );
        }
      }
      pollen(grid, time);
    };
  },
};
