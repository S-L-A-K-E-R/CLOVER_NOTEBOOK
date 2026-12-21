import { test } from "node:test";
import assert from "node:assert/strict";
import { cell } from "../src/model.ts";
import { chapters } from "../src/chapters.ts";

test("fold boundaries follow nested Markdown headings, not code, fences or quotes", () => {
  const cells = [
    "# One",
    "## Two",
    "~~~c\n# example\n~~~",
    "> # Quote",
    "### Three",
    "## Four",
    "End\n===",
  ].map((s) => cell("markdown", s));
  cells.splice(4, 0, cell("code", "#include <stdio.h>"));
  const { ends, parents } = chapters(
    cells,
    new Set([cells[0].id, cells[1].id]),
  );
  assert.equal(ends.get(0), 7);
  assert.equal(ends.get(1), 6);
  assert.equal(ends.get(5), 6);
  assert.equal(ends.size, 5);
  assert.deepEqual(parents.get(cells[4].id), [cells[0].id, cells[1].id]);
  assert.deepEqual(parents.get(cells[6].id), [cells[0].id]);
  assert.equal(parents.has(cells[7].id), false);
});
