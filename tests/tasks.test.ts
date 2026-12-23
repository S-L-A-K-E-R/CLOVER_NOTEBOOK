import { test } from "node:test";
import assert from "node:assert/strict";
import { findTags, tasks } from "../src/editor/tasks.ts";
import { newDoc, cell } from "../src/model.ts";
test("tasks use comment coordinates, ignoring strings, partial tags, markdown and output", () => {
  const header = newDoc(
    "x.h",
    'char *s="// BUG"; // TODO: next\n/*\n * fixme - align\n */ // DEBUG bug: handle zero',
  );
  const doc = newDoc("notes.ccnb");
  doc.cells = [cell("markdown", "// TODO"), cell("code", "// BUG: test")];
  const result = tasks([header, doc, newDoc("log.txt", "// TODO")]);
  assert.deepEqual(
    result.map((t) => [t.tag, t.line, t.col, t.detail]),
    [
      ["TODO", 1, 22, "next"],
      ["FIXME", 3, 4, "align"],
      ["BUG", 4, 14, "handle zero"],
      ["BUG", 1, 4, "test"],
    ],
  );
  assert.equal(result.at(-1)?.cell, doc.cells[1].id);
});

test("tags are found as whole words in any case", () => {
  assert.deepEqual(findTags("// todo: DEBUG, TODOs, Bug"), [
    { tag: "TODO", index: 3 },
    { tag: "BUG", index: 23 },
  ]);
});

test("only real comments count, whatever quotes and line ends are around them", () => {
  const found = (source: string) =>
    tasks([newDoc("a.c", source)]).map((t) => [t.tag, t.line, t.detail]);
  assert.deepEqual(found("int q = '\"'; // TODO one"), [["TODO", 1, "one"]]);
  assert.deepEqual(found('char *s = "\\"// TODO"; // BUG two'), [
    ["BUG", 1, "two"],
  ]);
  assert.deepEqual(found("int n = 1'000; // TODO three"), [
    ["TODO", 1, "three"],
  ]);
  assert.deepEqual(found("#error don't // TODO four"), [["TODO", 1, "four"]]);
  assert.deepEqual(found("// a \\\n TODO five\nint x; // FIXME six"), [
    ["TODO", 2, "five"],
    ["FIXME", 3, "six"],
  ]);
  assert.deepEqual(found("/* TODO not closed"), [["TODO", 1, "not closed"]]);
});
