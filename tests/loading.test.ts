import assert from "node:assert/strict";
import test from "node:test";
import { characterAt, createGrid } from "../src/loading/grid.ts";
import { defaultLooks, parseLook } from "../src/loading/look.ts";
import { defaultTheme } from "../src/theme.ts";
import { themes } from "../src/themes.ts";
import { randomFrom } from "../src/loading/math.ts";
import { previewedScene } from "../src/loading/preview.ts";
import { sceneIds, scenes, shuffled } from "../src/loading/scenes.ts";

const sizes = [
  [270, 80],
  [60, 70],
  [20, 6],
];

test("every scene draws valid characters at every moment and size", () => {
  for (const id of sceneIds)
    for (const [columns, rows] of sizes) {
      const grid = createGrid(columns, rows, 1.9);
      const draw = scenes[id].create(grid, randomFrom(7));
      for (let time = 0; time <= scenes[id].seconds; time += 0.5) {
        grid.clear();
        draw(time);
        grid.light.forEach((light, i) => {
          const code = characterAt(grid, i);
          if (!(light >= 0 && light <= 1 && code >= 32 && code < 127))
            assert.fail(`${id} at ${time} s: light ${light}, code ${code}`);
        });
      }
    }
});

const picture = (id: (typeof sceneIds)[number], seed: number, time: number) => {
  const grid = createGrid(200, 60, 1.9);
  scenes[id].create(grid, randomFrom(seed))(time);
  return grid;
};

test("scenes look different every time, and the same for one seed", () => {
  for (const id of sceneIds) {
    const { still } = scenes[id];
    assert.deepEqual(picture(id, 1, still).light, picture(id, 1, still).light);
    assert.notDeepEqual(
      picture(id, 1, still).light,
      picture(id, 2, still).light,
    );
  }
});

test("plants grow from the bottom along both sides", () => {
  const filled = (time: number, from: number, to: number) => {
    const { light, columns } = picture("vines", 3, time);
    return light.filter((value, i) => {
      const column = i % columns;
      return value > 0 && column >= from && column < to;
    }).length;
  };
  for (const [from, to] of [
    [0, 70],
    [130, 200],
  ]) {
    assert.ok(filled(1, from, to) < filled(2.5, from, to));
    assert.ok(filled(2.5, from, to) < filled(6, from, to));
  }
});

test("a random order shows every scene once", () => {
  for (let seed = 0; seed < 20; seed++)
    assert.deepEqual(
      shuffled(randomFrom(seed)).toSorted(),
      sceneIds.toSorted(),
    );
});

test("a damaged saved look falls back to the default", () => {
  for (const text of [null, "", "{", "null", "[]", '{"bg":"red","motion":-1}'])
    assert.deepEqual(parseLook(text, defaultLooks.light), defaultLooks.light);
  const look = { bg: "#ffffff", fg: "#000000", accent: "#00835d", motion: 0 };
  assert.deepEqual(parseLook(JSON.stringify(look), defaultLooks.light), look);
});

test("only ?loading opens the preview", () => {
  assert.equal(previewedScene("?loading"), "");
  assert.equal(previewedScene("?loading=meadow"), "meadow");
  assert.equal(previewedScene("?code=1"), undefined);
});

test("a first visit loads in the colors of its default theme", () => {
  for (const system of ["dark", "light"] as const) {
    const { bg, fg, accent } = themes[defaultTheme(system).theme].colors;
    assert.deepEqual(defaultLooks[system], { bg, fg, accent, motion: 1 });
  }
});
