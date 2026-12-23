import { clamp, smooth } from "./math.ts";

// The shape of a clover leaf with radius 1: hearts whose tips meet at 0, 0.

// One heart points along x. Each half is a cone from its tip to a circle.
const lobeX = 0.66;
const lobeY = 0.225;
const lobe = 0.285;
const lobeLength = lobeX ** 2 + lobeY ** 2;

/** How deep a point is inside one heart: 0 at the edge, up to 1 inside. */
export function heartDepth(x: number, y: number) {
  const side = Math.abs(y);
  const t = clamp((x * lobeX + side * lobeY) / lobeLength);
  const distance = Math.hypot(x - lobeX * t, side - lobeY * t);
  return (lobe * t - distance) / lobe;
}

/**
 * The brightness of a leaf at a point. Negative means that the leaf is not
 * there but so close that it hides what is behind, which gives it an outline.
 * Undefined means that nothing is there. `gap` is the width of that outline.
 */
export function leafLight(x: number, y: number, hearts: number, gap = 0) {
  const radius = Math.hypot(x, y);
  if (radius > 1 + gap) return;
  const turn = (Math.PI * 2) / hearts;
  const angle = Math.atan2(y, x);
  const own = angle - Math.round(angle / turn) * turn;
  const along = radius * Math.cos(own);
  const across = Math.abs(radius * Math.sin(own));
  const depth = heartDepth(along, across);
  if (depth <= 0) return depth > -gap / lobe ? -1 : undefined;
  // The pale arc that real clover leaves have, and a fold in the middle.
  const mark = 1 - clamp(Math.abs(along + across * 0.8 - 0.6) / 0.09);
  const fold = 1 - smooth(0, 0.07, across);
  // Light falls from above. Leaves are darker toward their center.
  return clamp(
    0.2 +
      0.4 * radius ** 1.5 +
      0.16 * Math.sqrt(depth) -
      0.16 * y +
      0.2 * mark -
      0.16 * fold,
    0.1,
  );
}
