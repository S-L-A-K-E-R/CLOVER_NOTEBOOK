import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  argv,
  cell,
  decodeNotebook,
  newDoc,
  serialize,
  stale,
  validName,
  unique,
} from "../src/model.ts";
import { diagnostics, notebookSource } from "../src/notebook.ts";
test("versioned .ccnb keeps code, Markdown, numeric points and output, regenerating only UI IDs", () => {
  const text = readFileSync("src/signals.ccnb", "utf8");
  const file = newDoc("x.ccnb", text);
  assert.equal(serialize(file), text);
  assert.equal(file.cells![1].output!.series[1].points.length, 241);
  assert.equal(file.cells![2].output!.text, "Peak-to-peak: 1.30\n");
  assert.notEqual(newDoc("second.ccnb", text).cells![1].id, file.cells![1].id);
  assert.ok(!serialize(file, false).includes('"output"'));
  const next = stale(file.cells!, 2);
  assert.ok(!next[1].output?.stale);
  assert.ok(next[2].output?.stale);
});
test("reject malformed notebooks and traversal names without loading them", () => {
  const valid = JSON.parse(readFileSync("src/signals.ccnb", "utf8"));
  assert.throws(() => decodeNotebook("foo"));
  assert.throws(() => decodeNotebook(JSON.stringify({ ...valid, version: 2 })));
  assert.throws(() =>
    decodeNotebook(
      JSON.stringify({ ...valid, cells: [{ kind: "script", source: "" }] }),
    ),
  );
  valid.cells[1].output.series[0].points[0] = ["a", 0];
  assert.throws(() => decodeNotebook(JSON.stringify(valid)));
  for (const name of [
    "../evil.c",
    "a/b.c",
    "a\\b.h",
    "-flag.c",
    "path\0.c",
    "evil.html",
    'a".c',
  ])
    assert.ok(!validName(name));
  assert.equal(unique("a.c", [newDoc("a.c")]), "a-2.c");
});
test("cell prefix, source locations and file-scope declarations", () => {
  const source = notebookSource(
    [
      cell("markdown", "never include"),
      cell("declarations", "double square(double x){return x*x;}"),
      cell("code", "#include <math.h>\nint n=4;"),
      cell("code", 'printf("%d",n);'),
    ],
    2,
  );
  assert.ok(!source.includes("never include") && !source.includes("printf"));
  assert.ok(source.indexOf("double square") < source.indexOf("int main("));
  assert.ok(source.indexOf("#include <math.h>") < source.indexOf("int main("));
  assert.match(source, /#line 1 "cell-3.c"\n\nint n=4;/);
});
test("Clang diagnostics keep real coordinates and remove terminal escapes", () => {
  const result = diagnostics(
    "> clang -cc1\n\x1b[31mcell-3.c:2:5: error: expected an expression\x1b[0m\n done.\n",
  );
  assert.deepEqual(result.problems, [
    {
      file: "cell-3.c",
      line: 2,
      col: 5,
      severity: "error",
      message: "expected an expression",
    },
  ]);
  assert.ok(!result.text.includes("clang"));
});
test("argument parsing handles quotes, empty args and escapes", () => {
  assert.deepEqual(argv("  \"one two\" three\\ four '' café  "), [
    "one two",
    "three four",
    "",
    "café",
  ]);
  assert.throws(() => argv('"open'));
});
