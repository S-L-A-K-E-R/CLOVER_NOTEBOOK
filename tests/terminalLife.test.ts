import assert from "node:assert/strict";
import test from "node:test";
import { characterAt, createGrid } from "../src/loading/grid.ts";
import { randomFrom } from "../src/loading/math.ts";
import { longestLine, pictureStart, soften } from "../src/terminalLife/room.ts";
import { lifeSceneIds, lifeScenes } from "../src/terminalLife/scenes.ts";

test("every terminal scene draws valid characters at any size", () => {
  for (const id of lifeSceneIds)
    for (const [columns, rows] of [
      [320, 17],
      [60, 60],
      [12, 5],
      [1, 1],
    ]) {
      const grid = createGrid(columns, rows, 1.9);
      const draw = lifeScenes[id].create(grid, randomFrom(7));
      for (let time = 0; time <= lifeScenes[id].seconds; time += 2.7) {
        grid.clear();
        draw(time);
        soften(grid, 0, 1);
        grid.light.forEach((light, i) => {
          const code = characterAt(grid, i);
          if (!(light >= 0 && light <= 0.6 && code >= 32 && code < 127))
            assert.fail(`${id}, ${columns} wide: light ${light}, code ${code}`);
        });
      }
    }
});

test("terminal scenes move, and their main plant is on the right", () => {
  for (const id of lifeSceneIds) {
    const picture = (time: number) => {
      const grid = createGrid(200, 17, 1.9);
      lifeScenes[id].create(grid, randomFrom(3))(time);
      return grid.light;
    };
    const best = picture(lifeScenes[id].still);
    assert.notDeepEqual(best, picture(lifeScenes[id].still + 2), id);
    const side = best.filter((light, i) => light > 0 && i % 200 >= 142);
    assert.ok(side.length > 60, `${id} shows ${side.length} characters`);
  }
});

test("the longest line counts output and input together", () => {
  assert.equal(longestLine([]), 0);
  assert.equal(
    longestLine([
      { kind: "cmd", text: "main.c" },
      { kind: "out", text: "one\nHow many? " },
      { kind: "in", text: "12\n" },
      { kind: "out", text: "four" },
    ]),
    12,
  );
  assert.equal(longestLine([{ kind: "out", text: "\tab" }]), 10);
  assert.equal(longestLine([{ kind: "out", text: "日本" }]), 4);
});

test("the picture keeps away from the text and disappears without room", () => {
  assert.equal(pictureStart(200, 0), 0);
  assert.equal(pictureStart(200, 40), 142);
  assert.equal(pictureStart(200, 160), 165);
  assert.equal(pictureStart(200, 190), 200);
  const grid = createGrid(200, 17, 1.9);
  lifeScenes.clovers.create(grid, randomFrom(3))(40);
  soften(grid, 142, 1);
  assert.ok(grid.light.some((light) => light > 0));
  assert.ok(grid.light.every((light, i) => !light || i % 200 >= 141));
});
