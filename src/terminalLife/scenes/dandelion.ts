import { code, rowAt } from "../../downloads/brush.ts";
import type { Grid } from "../../loading/grid.ts";
import { clamp, noiseAt, smooth, type Random } from "../../loading/math.ts";
import { drawGrass, putBehind } from "../nature.ts";
import type { LifeScene } from "../scenes.ts";

// Dandelions lose their seeds one by one, and the wind carries them across.
export const dandelion: LifeScene = {
  seconds: 70,
  still: 32,
  create(grid, random) {
    const { columns, height, aspect } = grid;
    const room = Math.min(height, 46);
    const plants = [
      { x: columns - 34, tall: 0.4, radius: 0.15, start: 4 },
      { x: columns - 14, tall: 0.62, radius: 0.22, start: 1 },
    ].map((plant) => ({
      x: plant.x + random() * 3,
      tall: plant.tall * room,
      radius: plant.radius * room,
      start: plant.start,
      seed: Math.floor(random() * 900),
      seeds: createSeeds(random, plant.start + 15),
    }));
    const seed = Math.floor(random() * 500);
    const ground = height - aspect / 2;

    return (time) => {
      drawGrass(grid, time, seed);
      for (const { x, tall, radius, start, seeds, ...plant } of plants) {
        const grown = smooth(0, 12, time - start);
        if (!grown) continue;
        const sway = Math.sin(time * 0.4 + x) * 1.2 - 1;
        const top = ground - tall * grown;
        for (let y = ground; y > top; y -= aspect) {
          const up = (ground - y) / tall;
          grid.put(
            Math.floor(x + sway * up * up),
            rowAt(grid, y),
            0.4 + 0.15 * up,
            code("|"),
          );
        }
        const head = { x: x + sway * grown * grown, y: top };
        const left = seeds.filter(({ leaves }) => leaves > time).length;
        drawHead(grid, {
          ...head,
          radius: radius * smooth(7, 15, time - start),
          full: left / seeds.length,
          seed: plant.seed,
          time,
        });
        for (const { leaves, angle, speed, phase } of seeds) {
          const age = time - leaves;
          if (age < 0) continue;
          // Slow at first, then with the wind to the left.
          const way = age - 1.5 * (1 - Math.exp(-age / 1.5));
          const flown = way * speed;
          const seedX = head.x + Math.cos(angle) * radius - flown;
          const seedY =
            head.y +
            Math.sin(angle) * radius +
            Math.sin(age * 0.5 + phase) * 1.8 -
            Math.sin(angle * 3 + phase) * flown * 0.05;
          const light = 0.7 * (1 - smooth(columns * 0.6, columns, flown));
          const column = Math.floor(seedX);
          const row = rowAt(grid, seedY);
          if (light <= 0.05 || row >= grid.rows - 1) continue;
          putBehind(grid, column, row, light, "*");
          putBehind(grid, column + 1, row + 1, light * 0.55, ".");
        }
      }
    };
  },
};

function createSeeds(random: Random, first: number) {
  return Array.from({ length: 13 }, (_, i) => ({
    // Two often leave together, then nothing happens for a while.
    leaves: first + Math.floor(i / 2) * 7 + random() * 4,
    angle: Math.PI * (0.6 + random() * 0.9),
    speed: 2.6 + random() * 1.8,
    phase: random() * 6.28,
  }));
}

type Head = {
  x: number;
  y: number;
  radius: number;
  // From 0, all seeds are gone, to 1.
  full: number;
  seed: number;
  time: number;
};
function drawHead(grid: Grid, { x, y, radius, full, seed, time }: Head) {
  if (radius < 1) return;
  for (let row = rowAt(grid, y - radius); row <= rowAt(grid, y + radius); row++)
    for (
      let column = Math.floor(x - radius);
      column <= Math.ceil(x + radius);
      column++
    ) {
      const dx = column + 0.5 - x;
      const dy = (row + 0.5) * grid.aspect - y;
      const distance = Math.hypot(dx, dy) / radius;
      if (distance > 1) continue;
      const own = noiseAt(seed + column * 57 + row * 131);
      // The outer seeds go first, the core stays.
      if (distance > 0.3 && own > 0.25 + full * 0.75) continue;
      const glint = Math.max(0, Math.sin(time * 0.6 + own * 40)) ** 6;
      grid.put(
        column,
        row,
        clamp(0.4 + distance * 0.35 + glint * 0.35 - (dy / radius) * 0.1),
        code(distance < 0.3 ? "@" : distance < 0.65 ? ":" : "*"),
      );
    }
}
