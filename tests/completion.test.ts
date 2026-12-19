import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc } from "../src/model.ts";
import { clangOptions, completionSource } from "../src/editor/completion.ts";
test("completion tracks the physical byte column of an unexecuted notebook cell", () => {
  const file = newDoc("fields.ccnb");
  file.cells = [
    cell("declarations", "typedef struct { int n; } Data;"),
    cell("code", "Data d;"),
    cell("code"),
  ];
  const line = "/* 日本 */ d.";
  const {
    code,
    line: row,
    column,
  } = completionSource(
    file,
    2,
    "#include <stdlib.h>\n" + line,
    20 + line.length,
  );
  assert.equal(code.split("\n")[row - 1], line);
  assert.equal(column, 1 + Buffer.byteLength(line));
  assert.match(code, /Data d;/);
  assert.doesNotMatch(code, /clover-caret/);
});
test("parse typed fields only and avoid duplicate completions", () => {
  const result = clangOptions(
    "COMPLETION: size : [#size_t#]size\nCOMPLETION: size : [#size_t#]size\nnoise\nCOMPLETION: values : [#int *#]values",
    true,
  );
  assert.deepEqual(
    result.map((c) => [c.label, c.detail]),
    [
      ["size", "size_t"],
      ["values", "int *"],
    ],
  );
});
