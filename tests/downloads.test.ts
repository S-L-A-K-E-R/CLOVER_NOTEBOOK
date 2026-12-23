import assert from "node:assert/strict";
import test from "node:test";
import { createPicker, designIds, designs } from "../src/downloads/designs.ts";
import { characterAt, createGrid } from "../src/loading/grid.ts";
import { randomFrom } from "../src/loading/math.ts";

const columns = [150, 60, 12, 1];

test("every download picture draws valid characters at any size", () => {
  for (const id of designIds)
    for (const wide of columns) {
      const grid = createGrid(wide, designs[id].rows, 1.9);
      const draw = designs[id].create(grid, randomFrom(7));
      for (let step = 0; step <= 40; step++) {
        grid.clear();
        draw(step * 0.37, step / 40);
        grid.light.forEach((light, i) => {
          const code = characterAt(grid, i);
          if (!(light >= 0 && light <= 1 && code >= 32 && code < 127))
            assert.fail(`${id}, ${wide} wide: light ${light}, code ${code}`);
        });
      }
    }
});

test("download pictures move with time and with progress", () => {
  const picture = (
    id: (typeof designIds)[number],
    time: number,
    at: number,
  ) => {
    const grid = createGrid(60, designs[id].rows, 1.9);
    designs[id].create(grid, randomFrom(3))(time, at);
    return grid.light;
  };
  for (const id of designIds) {
    assert.notDeepEqual(picture(id, 1, 0.5), picture(id, 1.7, 0.5), id);
    assert.notDeepEqual(picture(id, 1, 0.3), picture(id, 1, 0.7), id);
  }
});

test("downloads in a row get different pictures, and all of them come up", () => {
  for (let seed = 0; seed < 20; seed++) {
    const pick = createPicker(randomFrom(seed));
    const picked = Array.from({ length: 50 }, pick);
    picked.forEach((id, i) => assert.notEqual(id, picked[i - 1]));
    assert.equal(new Set(picked).size, designIds.length);
  }
});
