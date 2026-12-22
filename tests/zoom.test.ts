import test from "node:test";
import assert from "node:assert/strict";
import { defaults } from "../src/model.ts";
import {
  changeZoom,
  restoreZoom,
  zoomLevels,
  zoomShortcut,
} from "../src/zoom.ts";

test("zoom steps through every level and stops at both ends", () => {
  let zoom = zoomLevels[0];
  const visited = [zoom];
  while (changeZoom(zoom, "in") !== zoom)
    visited.push((zoom = changeZoom(zoom, "in")));
  assert.deepEqual(visited, zoomLevels);
  while (changeZoom(zoom, "out") !== zoom) zoom = changeZoom(zoom, "out");
  assert.equal(zoom, zoomLevels[0]);
  assert.equal(changeZoom(zoom, "reset"), 100);
});

test("unknown saved zoom values fall back to the default", () => {
  assert.equal(restoreZoom(defaults.zoom), 100);
  assert.equal(restoreZoom(150), 150);
  for (const value of [undefined, null, "150", 0, -100, 9000, NaN, 101])
    assert.equal(restoreZoom(value), 100);
});

test("zoom shortcuts work across keyboard layouts and leave browser zoom alone", () => {
  const press = (key: string, code: string, mods = {}) =>
    zoomShortcut({
      key,
      code,
      altKey: true,
      shiftKey: true,
      ctrlKey: false,
      metaKey: false,
      ...mods,
    });
  assert.equal(press("+", "Equal"), "in");
  assert.equal(press("_", "Minus"), "out");
  assert.equal(press(")", "Digit0"), "reset");
  assert.equal(press("±", "Equal"), "in", "macOS Option characters");
  assert.equal(press("+", "BracketRight"), "in", "German +");
  assert.equal(press("+", "NumpadAdd"), "in");
  assert.equal(press("F", "KeyF"), undefined);
  assert.equal(
    press("+", "Equal", { ctrlKey: true, altKey: false }),
    undefined,
  );
  assert.equal(press("+", "Equal", { shiftKey: false }), undefined);
});
