import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultGlassTransparency,
  restoreGlassTransparency,
} from "../src/glassTransparency.ts";

test("a saved glass transparency is kept only when the slider offers it", () => {
  assert.equal(restoreGlassTransparency(0), 0);
  assert.equal(restoreGlassTransparency(80), 80);
  for (const wrong of [undefined, "50", 42, -5, 85, NaN])
    assert.equal(restoreGlassTransparency(wrong), defaultGlassTransparency);
});
