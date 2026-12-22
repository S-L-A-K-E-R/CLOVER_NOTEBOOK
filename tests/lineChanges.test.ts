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

test("added and removed lines leave the text around them alone", () => {
  assert.deepEqual(apply("a\nb\nc", "a\nx\nb\nc"), [
    { from: 2, to: 2, insert: "x\n" },
  ]);
  assert.equal(apply("a\nb\nc", "a\nc").length, 1);
  assert.equal(apply("a\na\na", "a\na").length, 1);
});

test("carriage returns replace the whole text", () => {
  assert.deepEqual(lineChanges("a\nb", "a\r\nb"), [
    { from: 0, to: 3, insert: "a\r\nb" },
  ]);
});
