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
import { diagnostics, planNotebook, MAX_STEPS } from "../src/notebook.ts";
import { SessionRun } from "../src/runtime/session.ts";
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
test("Run All builds document order with source locations and file-scope declarations", () => {
  const { source, indices } = planNotebook([
    cell("markdown", "never include"),
    cell("declarations", "double square(double x){return x*x;}"),
    cell("code", "#include <math.h>\nint n=4;"),
    cell("code", 'printf("%d",n);'),
  ]);
  assert.deepEqual(indices, [1, 2, 3]);
  assert.ok(!source.includes("never include") && source.includes("printf"));
  assert.ok(source.indexOf("double square") < source.indexOf("int main("));
  assert.ok(source.indexOf("#include <math.h>") < source.indexOf("int main("));
  assert.match(source, /#line 1 "cell-3.c"\n\nint n=4;/);
});
test("a single run appends a frozen step even after edits, reorders or deletion", () => {
  const cells = [
    cell("code", 'printf("%d", x);'),
    cell("code", "int x=3;"),
    cell("code", "int x=8;"),
  ];
  const init = planNotebook(cells, 1);
  assert.deepEqual(init.indices, [1]);
  assert.ok(!init.source.includes("printf") && !init.source.includes("x=8"));
  const before = planNotebook(cells, 0, init.steps);
  cells[1].source = "broken @;";
  const write = planNotebook(cells, 2, before.steps);
  const after = planNotebook([cells[2], cells[0]], 1, write.steps);
  assert.deepEqual(after.indices, [-1, 1, 0, 1]);
  assert.deepEqual(
    after.steps.map((s) => s.source),
    ["int x=3;", cells[0].source, "int x=8;", cells[0].source],
  );
  assert.match(after.source, /#line 1 "cell-2.c"\nprintf/);
  assert.equal(planNotebook(cells, undefined, after.steps).steps.length, 3);
  assert.throws(() => planNotebook([cell("markdown")], 0), /Select/);
  assert.throws(
    () => planNotebook(cells, 0, Array(MAX_STEPS).fill(cells[0])),
    /session full/,
  );
});
test("a rerun of one Declarations cell emits just its latest definition", () => {
  const fn = cell("declarations", "int twice(int x){return x+x;}");
  const first = planNotebook([fn], 0);
  const next = planNotebook(
    [{ ...fn, source: "int twice(int x){return 2*x;}" }],
    0,
    first.steps,
  );
  assert.equal(next.source.match(/int twice/g)?.length, 1);
  assert.ok(next.source.includes("return 2*x"));
  assert.equal(next.steps.length, 2);
});
test("host input is kept per step and replay cannot ask for another step's input", () => {
  const run = new SessionRun({
    count: 2,
    previous: [[{ type: "input", input: "8" }]],
  });
  run.enter(0);
  assert.equal(run.silent, true);
  assert.equal(run.read("input")?.input, "8");
  assert.equal(run.result, undefined);
  run.enter(1);
  assert.equal(run.silent, false);
  run.record({ type: "input", input: null });
  run.enter(2);
  assert.deepEqual(run.result, [[{ type: "input", input: null }]]);
  const drift = new SessionRun({ count: 2, previous: [[]] });
  drift.enter(0);
  assert.throws(() => drift.read("input"), /Restart/);
  assert.throws(() => drift.enter(2), /transition/);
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
