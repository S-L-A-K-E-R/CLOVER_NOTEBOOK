import test from "node:test";
import assert from "node:assert/strict";
import { resolveAction } from "../src/runtime/repeat.ts";
import { newDoc, cell } from "../src/model.ts";
test("never fall back to a different target after removal or conversion to Markdown", () => {
  const file = newDoc("one.ccnb"),
    c = file.cells![0];
  const last = {
    fileId: file.id,
    cellId: c.id,
    action: "run" as const,
    through: false,
  };
  assert.equal(resolveAction(last, [newDoc("one.ccnb")]), undefined);
  assert.equal(resolveAction(last, [{ ...file, cells: [cell()] }]), undefined);
  assert.equal(
    resolveAction(last, [{ ...file, cells: [{ ...c, kind: "markdown" }] }]),
    undefined,
  );
  assert.equal(
    resolveAction(last, [{ ...file, name: "two.ccnb", cells: [cell(), c] }])
      ?.label,
    "Rerun two.ccnb · cell 2",
  );
});
