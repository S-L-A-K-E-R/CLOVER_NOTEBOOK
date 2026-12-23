import assert from "node:assert/strict";
import { test } from "node:test";
import { newDoc, type Workspace } from "../src/model.ts";
import { toggleItem, type Selection } from "../src/selection.ts";
import { moveTabs, nextTabPlace } from "../src/workspace.ts";

const docs = ["a.c", "b.c", "c.c", "d.c"].map((name) => newDoc(name));
const [a, b, c, d] = docs;
const w: Workspace = {
  name: "Tabs",
  files: docs,
  tabs: docs.map((f) => f.id),
  active: a.id,
};
const order = (next: Workspace) =>
  next.tabs
    .map((id) => docs.find((f) => f.id === id)!.name.slice(0, 1))
    .join("");

test("tabs move before another tab or to the end", () => {
  assert.equal(order(moveTabs(w, [b], a.id)), "bacd");
  assert.equal(order(moveTabs(w, [a], d.id)), "bcad");
  assert.equal(order(moveTabs(w, [a], null)), "bcda");
  // The tab to land before was closed during the drag.
  assert.equal(order(moveTabs(w, [a], "closed")), "bcda");
  assert.equal(moveTabs(w, [b], a.id).active, a.id);
  assert.deepEqual(moveTabs(w, [b], a.id).files, docs);
});

test("several tabs move together and keep their order", () => {
  assert.equal(order(moveTabs(w, [d, b], a.id)), "bdac");
  assert.equal(order(moveTabs(w, [a, c], null)), "bdac");
  // Dropped on one of themselves, they gather there.
  assert.equal(order(moveTabs(w, [a, c], c.id)), "bacd");
});

test("a drop that changes nothing returns the same workspace", () => {
  assert.equal(moveTabs(w, [b], b.id), w);
  assert.equal(moveTabs(w, [b], c.id), w);
  assert.equal(moveTabs(w, [c, d], null), w);
});

test("tabs step to the left and right and stop at the ends", () => {
  const step = (files: typeof docs, direction: "left" | "right") =>
    order(moveTabs(w, files, nextTabPlace(w, files, direction)));
  assert.equal(step([b], "left"), "bacd");
  assert.equal(step([b], "right"), "acbd");
  assert.equal(step([a], "left"), "abcd");
  assert.equal(step([c], "right"), "abdc");
  assert.equal(step([d], "right"), "abcd");
  assert.equal(step([b, c], "right"), "adbc");
  assert.equal(step([b, c], "left"), "bcad");
});

test("ranges grow and shrink from their anchor and keep what was picked before", () => {
  const visible = ["1", "2", "3", "4", "5"];
  const picked = (s: Selection) => [...s.ids].sort().join("");
  let s = toggleItem({ ids: new Set() }, visible, "1", false);
  s = toggleItem(s, visible, "3", false);
  assert.equal(picked(s), "13");
  s = toggleItem(s, visible, "5", true);
  assert.equal(picked(s), "1345");
  s = toggleItem(s, visible, "4", true);
  assert.equal(picked(s), "134");
  s = toggleItem(s, visible, "3", false);
  assert.equal(picked(s), "14");
});
