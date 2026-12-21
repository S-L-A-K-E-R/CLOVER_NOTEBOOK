import { test } from "node:test";
import assert from "node:assert/strict";
import { importPlan, readImport } from "../src/imports.ts";
import { newDoc } from "../src/model.ts";
test("replacement is case insensitive, keeps unrelated files, and does not mutate the source", async () => {
  const old = newDoc("Input.txt", "42"),
    other = newDoc("main.c");
  const w = {
    files: [old, other],
    tabs: [old.id, other.id],
    name: "one",
    active: old.id,
  };
  const batch = await readImport([
    new File(["7"], "input.txt"),
    new File(["8"], "input-2.txt"),
  ]);
  const result = importPlan(w, batch, "replace");
  assert.deepEqual(
    result.next.files.map((f) => f.name),
    ["main.c", "input.txt", "input-2.txt"],
  );
  assert.ok(!result.next.tabs.includes(old.id));
  assert.equal(result.next.files[1].source, "7");
  assert.deepEqual(
    importPlan(w, batch, "both").files.map((f) => f.name),
    ["input-3.txt", "input-2.txt"],
  );
  assert.equal(old.source, "42");
});
