import assert from "node:assert/strict";
import test from "node:test";
import { defaults } from "../src/model.ts";
import {
  motionScale,
  motionSpeeds,
  restoreMotionSpeed,
} from "../src/motionSpeed.ts";

test("animation speeds go from slow to instant around today's speed", () => {
  const scales = motionSpeeds.map(motionScale);
  assert.deepEqual(
    scales,
    scales.toSorted((a, b) => b - a),
  );
  assert.equal(motionScale(defaults.motionSpeed), 1);
  assert.equal(scales.at(-1), 0);
});

test("unknown saved animation speeds fall back to the default", () => {
  assert.equal(restoreMotionSpeed("Instant"), "Instant");
  for (const value of [undefined, null, 0, "instant", "constructor"])
    assert.equal(restoreMotionSpeed(value), "Normal");
});
