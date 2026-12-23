import { plain } from "../grid.ts";
import { heartDepth } from "../leaf.ts";
import { band, clamp, smooth, unfold } from "../math.ts";
import type { SceneType } from "../scenes.ts";

// A solid four-leaf clover that turns, with a ring of C around it.

const thickness = 0.15;
const code = "#include <clover.h>   int main(void) { return grow(4); }   ";

/** Points on the surface with their normals: x, y, z, nx, ny, nz each. */
function surface(spacing: number) {
  const values: number[] = [];
  const heightAt = (x: number, y: number) => {
    const depth = clamp(heartDepth(x, y));
    // Round toward the edge, with a fold along the middle.
    return (
      thickness * Math.sqrt(1 - (1 - depth) ** 2) -
      0.05 * band(y, 0.05) * smooth(0, 0.3, depth)
    );
  };
  const step = 0.01;
  for (let x = 0; x < 1; x += spacing)
    for (let y = -0.55; y < 0.55; y += spacing) {
      if (heartDepth(x, y) <= 0) continue;
      const z = heightAt(x, y);
      // Steep edges would leave holes when seen from the side.
      let nx = (heightAt(x - step, y) - heightAt(x + step, y)) / (2 * step);
      let ny = (heightAt(x, y - step) - heightAt(x, y + step)) / (2 * step);
      const length = Math.hypot(nx, ny, 1);
      nx /= length;
      ny /= length;
      for (let turn = 0; turn < 4; turn++) {
        const cos = [1, 0, -1, 0][turn];
        const sin = [0, 1, 0, -1][turn];
        for (const face of [1, -1])
          values.push(
            x * cos - y * sin,
            x * sin + y * cos,
            z * face,
            nx * cos - ny * sin,
            nx * sin + ny * cos,
            face / length,
          );
      }
    }
  // The stem leaves between two hearts and bends.
  for (let t = 0; t < 1; t += spacing * 0.8)
    for (let a = 0; a < Math.PI * 2; a += spacing / 0.06) {
      const radius = 0.045 + 0.02 * t;
      values.push(
        0.72 * t + 0.16 * t * t + Math.cos(a) * radius * 0.7,
        0.95 * t - Math.cos(a) * radius * 0.7,
        Math.sin(a) * radius - 0.1 * t,
        Math.cos(a) * 0.7,
        -Math.cos(a) * 0.7,
        Math.sin(a),
      );
    }
  return new Float32Array(values);
}

export const clover3d: SceneType = {
  name: "3D clover",
  seconds: 11,
  still: 2.2,
  logo: false,
  create(grid, random) {
    const { columns, rows, aspect, height, light } = grid;
    const size = Math.min(columns * 0.38, height * 0.37);
    const points = surface(0.62 / size);
    const depths = new Float32Array(columns * rows);
    const middle = height * 0.45;
    const direction = random() < 0.5 ? 1 : -1;
    const start = random() * 0.4 - 0.2;
    const tiltOfRing = 0.28 + random() * 0.2;

    return (time) => {
      depths.fill(-Infinity);
      const grown = unfold(time / 1.3);
      // Slower while its face shows than while its edge does.
      const turned = time * 0.95;
      const spin =
        direction *
        (start +
          turned -
          0.32 * Math.sin(2 * turned) +
          3 * (1 - clamp(time / 1.3)) ** 2);
      const tilt = -0.32 + Math.sin(time * 0.6) * 0.16;
      const roll = Math.PI / 4 + Math.sin(time * 0.45) * 0.14;
      const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
      const [cs, ss] = [Math.cos(spin), Math.sin(spin)];
      const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
      // The light moves too, which makes the reflections travel.
      let lx = Math.sin(time * 0.8) * 0.6 - 0.25;
      let ly = -0.55;
      let lz = 0.75;
      const l = Math.hypot(lx, ly, lz);
      lx /= l;
      ly /= l;
      lz /= l;
      // Halfway between the light and the viewer.
      const h = Math.hypot(lx, ly, lz + 1);
      const flash = ((time * 0.55) % 2.4) - 1.2;

      for (let i = 0; i < points.length; i += 6) {
        const px = points[i];
        const py = points[i + 1];
        const x1 = px * cr - py * sr;
        const y1 = px * sr + py * cr;
        const x2 = x1 * cs + points[i + 2] * ss;
        const z2 = points[i + 2] * cs - x1 * ss;
        const y3 = y1 * ct - z2 * st;
        const z3 = y1 * st + z2 * ct;
        const near = (3.4 / (3.4 - z3)) * size * grown;
        const column = Math.floor(columns / 2 + x2 * near);
        const row = Math.floor((middle + y3 * near) / aspect);
        if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
        const cell = row * columns + column;
        if (z3 <= depths[cell]) continue;
        const nx = points[i + 3];
        const ny = points[i + 4];
        const nx1 = nx * cr - ny * sr;
        const ny1 = nx * sr + ny * cr;
        const nx2 = nx1 * cs + points[i + 5] * ss;
        const nz2 = points[i + 5] * cs - nx1 * ss;
        const ny3 = ny1 * ct - nz2 * st;
        const nz3 = ny1 * st + nz2 * ct;
        if (nz3 < -0.05) continue;
        depths[cell] = z3;
        const lit = Math.max(0, nx2 * lx + ny3 * ly + nz3 * lz);
        const half = Math.max(0, (nx2 * lx + ny3 * ly + nz3 * (lz + 1)) / h);
        const rim = (1 - Math.max(0, nz3)) ** 3;
        light[cell] = clamp(
          0.13 +
            0.5 * lit +
            0.6 * half ** 26 +
            0.16 * rim +
            0.4 * band(px + py - flash, 0.1) * lit,
          0.08,
        );
      }

      // Characters on a ring, in front of the clover and behind it.
      const ring = Math.min(size * 1.42, columns * 0.47);
      const count = Math.floor((Math.PI * 2 * ring) / 2 / code.length) || 1;
      const total = count * code.length;
      const shown = smooth(0.7, 2.4, time) * total;
      for (let i = 0; i < shown; i++) {
        const character = code.charCodeAt(i % code.length);
        if (character === 32) continue;
        const angle = (-i / total) * Math.PI * 2 + time * 0.35 + Math.PI / 2;
        const z = Math.sin(angle);
        const x = Math.cos(angle);
        const y = z * tiltOfRing + x * 0.16 * direction;
        const column = Math.round(columns / 2 + x * ring);
        const row = Math.floor((middle + y * ring) / aspect);
        if (column < 0 || row < 0 || column >= columns || row >= rows) continue;
        const cell = row * columns + column;
        if (z * 1.42 <= depths[cell]) continue;
        const glint = band(((i / total + time * 0.22) % 1) - 0.5, 0.03);
        grid.put(
          column,
          row,
          clamp(0.24 + 0.2 * (z + 1) + 0.5 * glint),
          character,
          plain,
        );
      }
    };
  },
};
