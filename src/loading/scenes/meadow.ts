import { band, clamp, noiseAt, smooth } from "../math.ts";
import type { SceneType } from "../scenes.ts";

// A flight over hills in the wind, with curtains of light in the sky.
export const meadow: SceneType = {
  name: "Hills",
  seconds: 10,
  still: 4,
  logo: true,
  create(grid, random) {
    const { columns, rows, aspect, height } = grid;
    const offset = random() * 100;
    const drift = random() < 0.5 ? 1 : -1;
    const horizon = height * 0.6;
    const hill = (x: number, z: number) =>
      Math.sin(x * 0.055 + offset) * 5 +
      Math.sin(z * 0.075 + x * 0.02) * 6 +
      Math.sin(x * 0.13 - z * 0.11 + offset) * 1.8;
    const steps: number[] = [];
    for (let z = 9; z < 210; z *= 1.04) steps.push(z);

    return (time) => {
      const risen = smooth(0, 1.8, time);
      const ahead = time * 9;
      for (let column = 0; column < columns; column++) {
        const across = (column - columns / 2) / columns;
        // Curtains of light: a few slow waves decide where they hang.
        const curtain =
          Math.sin(across * 9 + time * 0.35 * drift + offset) +
          Math.sin(across * 23 - time * 0.5 + offset * 2) * 0.6;
        const lower =
          height * (0.34 + 0.07 * Math.sin(across * 6 + time * 0.3));
        const strength = clamp(curtain * 0.5 + 0.25) * risen;
        const fold = 0.7 + 0.3 * Math.sin(column * 0.45 + time * 1.4);
        for (let row = 0; row * aspect < horizon; row++) {
          const y = row * aspect;
          const i = row * columns + column;
          const glow =
            y < lower
              ? strength * fold * (y / lower) ** 1.6 * 0.7
              : strength * fold * 0.7 * band(y - lower, 4);
          if (glow > 0.05)
            grid.put(
              column,
              row,
              glow,
              glow > 0.2 ? 124 : glow > 0.1 ? 58 : 46,
            );
          else if (noiseAt(i) > 0.985)
            grid.put(
              column,
              row,
              risen * (0.3 + 0.25 * Math.sin(time * 2 + i)),
              noiseAt(i + 7) > 0.8 ? 43 : 46,
            );
        }
        // From near to far, a hill hides everything behind it that is lower.
        let covered = rows;
        for (const z of steps) {
          if (covered <= 0) break;
          const x = across * z * 1.9 + time * 2 * drift;
          const far = z + ahead;
          const top = hill(x, far);
          const y = horizon + ((17 - top * risen) * height * 0.62) / z;
          const row = Math.max(0, Math.floor(y / aspect));
          if (row >= covered) continue;
          const slopeX = hill(x + 1, far) - top;
          const slopeZ = hill(x, far + 1) - top;
          const lit = clamp(0.4 + slopeX * 0.85 * drift - slopeZ * 1.1);
          const fog = clamp(1.12 - z / 215);
          // Gusts of wind bend the grass, and it shines there.
          const gust = band(
            Math.sin(x * 0.06 + far * 0.045 - time * 1.6) - 1,
            0.16,
          );
          const tuft = noiseAt(
            Math.floor(x * 1.3) * 977 + Math.floor(far * 1.3),
          );
          const light = clamp(
            (0.06 + 0.6 * lit + 0.5 * gust * lit + (tuft - 0.5) * 0.24) *
              fog *
              risen,
            0.05,
          );
          for (let at = row; at < covered; at++)
            grid.put(column, at, at === row ? Math.min(1, light + 0.1) : light);
          covered = row;
        }
      }
    };
  },
};
