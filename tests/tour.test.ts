import assert from "node:assert/strict";
import test from "node:test";
import { around, placeCard } from "../src/workbench/tour/place.ts";

const card = { width: 300, height: 200 };
const page = { width: 1400, height: 900 };
const gap = 10;

test("one box surrounds everything that a stop shows", () => {
  assert.equal(around([]), undefined);
  assert.deepEqual(
    around([
      { left: 0, top: 50, width: 40, height: 40 },
      { left: 60, top: 20, width: 200, height: 500 },
    ]),
    { left: 0, top: 20, width: 260, height: 500 },
  );
});

test("the card goes beside a panel, on the side with room", () => {
  const panel = { left: 0, top: 50, width: 250, height: 800 };
  assert.deepEqual(placeCard(panel, card, page, { gap, beside: true }), {
    left: 260,
    top: 50,
  });
  // As in Arabic, where the panel is on the right.
  assert.deepEqual(
    placeCard({ ...panel, left: 1150 }, card, page, {
      gap,
      beside: true,
      reversed: true,
    }),
    { left: 840, top: 50 },
  );
});

test("the card goes below a button, or above it at the bottom", () => {
  const button = { left: 600, top: 10, width: 100, height: 30 };
  assert.deepEqual(placeCard(button, card, page, { gap }), {
    left: 500,
    top: 50,
  });
  assert.deepEqual(placeCard({ ...button, top: 860 }, card, page, { gap }), {
    left: 500,
    top: 650,
  });
});

test("the card is always whole on the page", () => {
  const targets = [
    undefined,
    { left: 0, top: 0, width: 1400, height: 900 },
    { left: 1380, top: 0, width: 20, height: 20 },
    { left: 0, top: 880, width: 20, height: 20 },
  ];
  for (const small of [page, { width: 340, height: 600 }])
    for (const target of targets)
      for (const beside of [true, false]) {
        const { left, top } = placeCard(target, card, small, { gap, beside });
        assert.ok(left >= 0 && left + card.width <= small.width);
        assert.ok(top >= 0 && top + card.height <= small.height);
      }
});
