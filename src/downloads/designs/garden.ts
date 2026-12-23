import { clamp, unfold } from "../../loading/math.ts";
import { code, drawLeaf, rowAt } from "../brush.ts";
import type { Design } from "../designs.ts";

// Clovers come up one after the other and sway above the grass.
export const garden: Design = {
  rows: 13,
  create(grid, random) {
    const { columns, rows, height } = grid;
    const count = Math.max(2, Math.round(columns / 13));
    const plants = Array.from({ length: count }, (_, i) => ({
      x: ((i + 0.5) / count) * columns,
      radius: 6.2 + random() * 1,
      tall: height * (0.45 + random() * 0.2),
      hearts: random() < 0.4 ? 4 : 3,
      phase: random() * 6,
    }));
    const blades = Array.from({ length: columns }, random);
    const ground = height - grid.aspect / 2;
    return (time, progress) => {
      const reached = progress * columns;
      for (let column = 0; column < columns; column++) {
        const grown = column < reached;
        const wind = Math.sin(time * 2 - column * 0.25);
        const blade = wind > 0.4 ? "/" : wind < -0.4 ? "\\" : "|";
        grid.put(
          column,
          rows - 1,
          grown ? 0.45 + 0.2 * blades[column] : 0.2,
          code(grown ? blade : "_"),
        );
      }
      for (const { x, radius, tall, hearts, phase } of plants) {
        const grown = clamp((reached - x + 5) / 12);
        if (!grown) continue;
        const sway = Math.sin(time * 1.3 - x * 0.12) * 1.2 * grown;
        const top = ground - tall * grown;
        for (let y = ground - 1; y > top; y -= grid.aspect) {
          const up = (ground - y) / tall;
          grid.put(Math.floor(x + sway * up), rowAt(grid, y), 0.5, code("|"));
        }
        drawLeaf(grid, {
          x: x + sway,
          y: top,
          radius: radius * unfold(grown),
          turn: phase + sway * 0.12,
          hearts,
          shade: 1 + 0.35 * Math.sin(time * 2.2 + phase),
        });
      }
    };
  },
};
