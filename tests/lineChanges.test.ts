import test from "node:test";
import assert from "node:assert/strict";
import { lineChanges } from "../src/editor/lineChanges.ts";

function apply(text: string, after: string) {
  const changes = lineChanges(text, after);
  for (const { from, to, insert } of changes.toReversed())
    text = text.slice(0, from) + insert + text.slice(to);
  assert.equal(text, after);
  return changes;
}

test("a rename only touches the changed part of each line", () => {
  assert.deepEqual(
    apply("int size;\nx;\nreturn size;", "int n;\nx;\nreturn n;"),
    [
      { from: 4, to: 8, insert: "n" },
      { from: 20, to: 24, insert: "n" },
    ],
  );
  apply("aa", "aaa");
  apply("aaa", "aa");
  apply("", "x");
  assert.deepEqual(apply("same\n", "same\n"), []);
});

test("added lines and carriage returns replace the whole text", () => {
  assert.equal(apply("a\nb", "a\nb\nc").length, 1);
  assert.deepEqual(lineChanges("a\nb", "a\r\nb"), [
    { from: 0, to: 3, insert: "a\r\nb" },
  ]);
});
