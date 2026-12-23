import assert from "node:assert/strict";
import test from "node:test";
import { lensMap } from "../src/ui/liquidGlass/lens.ts";

const shape = { width: 120, height: 80, radius: 16, bezel: 20, margin: 0 };

// Red and green at a point, as how far it looks right and down.
function bendAt(lens: typeof shape, x: number, y: number) {
  const { pixels, columns } = lensMap(lens);
  const at = (y * columns + x) * 4;
  return [pixels[at] - 128, pixels[at + 1] - 128];
}

test("the middle of the glass shows what is right behind it", () => {
  assert.deepEqual(bendAt(shape, 60, 40), [0, 0]);
  assert.deepEqual(bendAt(shape, 25, 40), [0, 0]);
});

test("every edge looks towards the middle, most at the rim", () => {
  const [left] = bendAt(shape, 0, 40);
  const [nearLeft] = bendAt(shape, 8, 40);
  assert.ok(left > 100 && nearLeft > 0 && nearLeft < left);
  assert.ok(bendAt(shape, 119, 40)[0] < -100);
  assert.ok(bendAt(shape, 60, 0)[1] > 100);
  assert.ok(bendAt(shape, 60, 79)[1] < -100);
  const [x, y] = bendAt(shape, 7, 7);
  assert.ok(x > 0 && x === y);
});

test("a margin moves the shape and stays straight itself", () => {
  const wide = { ...shape, margin: 10 };
  assert.equal(lensMap(wide).columns, 140);
  assert.deepEqual(bendAt(wide, 5, 50), [0, 0]);
  assert.deepEqual(bendAt(wide, 10, 50), bendAt(shape, 0, 40));
});

test("a menu smaller than its edges still has a valid shape", () => {
  const { pixels } = lensMap({ ...shape, width: 12, height: 10 });
  assert.equal(pixels.length, 12 * 10 * 4);
});
