import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  argv,
  cell,
  decodeNotebook,
  newDoc,
  serialize,
  validName,
  unique,
} from "../src/model.ts";
import {
  diagnostics,
  editedCells,
  explainCells,
  planNotebook,
  MAX_STEPS,
} from "../src/notebook.ts";
import { languageOf } from "../src/language.ts";
import { SessionRun } from "../src/runtime/session.ts";
test("versioned .ccnb keeps code, Markdown, numeric points and output, regenerating only UI IDs", () => {
  const text = readFileSync("src/signals.ccnb", "utf8");
  const file = newDoc("x.ccnb", text);
  assert.equal(serialize(file), text);
  assert.equal(file.cells![1].output!.series[1].points.length, 241);
  assert.equal(file.cells![2].output!.text, "Peak-to-peak: 1.30\n");
  assert.notEqual(newDoc("second.ccnb", text).cells![1].id, file.cells![1].id);
  assert.ok(!serialize(file, false).includes('"output"'));
  const next = editedCells(
    file,
    file.cells!.with(2, { ...file.cells![2], source: 'puts("new");' }),
  );
  assert.ok(!next[1].output?.stale);
  assert.ok(next[2].output?.stale);
});
test("Free is the default and ordered execution survives portable exports", () => {
  const file = newDoc("demo.ccnb");
  assert.equal(file.executionMode, "free");
  const legacy = serialize(file);
  assert.ok(!legacy.includes("executionMode"));
  assert.equal(newDoc("legacy.ccnb", legacy).executionMode, "free");
  const ordered = serialize({ ...file, executionMode: "top-to-bottom" }, false);
  assert.equal(newDoc("ordered.ccnb", ordered).executionMode, "top-to-bottom");
  assert.throws(
    () => decodeNotebook(ordered.replace("top-to-bottom", "unknown")),
    /execution mode/,
  );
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
    "evil?.c",
    "",
    "..",
    'a".c',
  ])
    assert.ok(!validName(name));
  assert.equal(unique("a.c", [newDoc("a.c")]), "a-2.c");
  const long = newDoc("a".repeat(89) + ".ccnb");
  const copy = newDoc(unique(long.name, [long]));
  assert.equal(copy.name, "a".repeat(87) + "-2.ccnb");
  assert.equal(unique(long.name, [long, copy]), "a".repeat(87) + "-3.ccnb");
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
test("Top to bottom uses current source through the selection, independent of history", () => {
  const cells = [
    cell("declarations", "int twice(int x){return 2*x;}"),
    cell("markdown", "skip me"),
    cell("code", "int x=3;"),
    cell("code", 'printf("%d",twice(x));'),
    cell("code", "x=8;"),
  ];
  const history = planNotebook(cells).steps;
  cells[2].source = "int x=7;";
  const prefix = planNotebook(cells, 3, history, "top-to-bottom");
  assert.equal(prefix.replay, 0);
  assert.deepEqual(prefix.indices, [0, 2, 3]);
  assert.match(prefix.source, /#line 1 "cell-3.c"\nint x=7;/);
  assert.doesNotMatch(prefix.source, /skip me|x=8|x=3/);
  assert.deepEqual(
    planNotebook(cells, undefined, history, "top-to-bottom"),
    planNotebook(cells),
  );
  assert.throws(
    () => planNotebook(cells, 1, history, "top-to-bottom"),
    /Select/,
  );
});
test("only dependent results become stale after ordered edits, moves and deletions", () => {
  const file = newDoc("ordered.ccnb");
  const cells = ["a", "b", "c"].map((source) => ({
    ...cell("code", source),
    output: { text: source, series: [] },
  }));
  file.cells = cells;
  const edit = cells.with(1, { ...cells[1], source: "new" });
  const flags = (next: typeof file.cells) =>
    editedCells(file, next).map((c) => !!c.output?.stale);
  assert.deepEqual(flags(edit), [false, true, false]);
  file.executionMode = "top-to-bottom";
  assert.deepEqual(flags(edit), [false, true, true]);
  assert.deepEqual(flags([cells[0], cells[2], cells[1]]), [false, true, true]);
  assert.deepEqual(flags(cells.toSpliced(1, 1)), [false, true]);
  assert.deepEqual(flags([cell("markdown"), ...cells]), [
    false,
    false,
    false,
    false,
  ]);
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
test("ordered runs neither reuse nor retain previous inputs", () => {
  const run = new SessionRun({
    count: 1,
    ordered: true,
    previous: [[{ type: "input", input: "old" }]],
  });
  run.enter(0);
  assert.equal(run.silent, false);
  assert.equal(run.read("input"), undefined);
  run.record({ type: "input", input: "new" });
  run.enter(1);
  assert.deepEqual(run.result, [[]]);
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

test("a C++ notebook says so in its file, and one in C stays as it was", () => {
  const file = newDoc("demo.ccnb");
  assert.ok(!serialize(file).includes("language"));
  const text = serialize({ ...file, language: "c++" });
  assert.equal(newDoc("again.ccnb", text).language, "c++");
  // The name decides for a .cppcnb file, which doesn't repeat it inside.
  const named = newDoc("again.cppcnb", text);
  assert.equal(languageOf(named), "c++");
  assert.ok(!serialize(named).includes("language"));
  assert.equal(languageOf(newDoc("new.cppcnb")), "c++");
  assert.equal(serialize(newDoc("again.ccnb", text)), text);
  const inC = text.replace('"c++"', '"c"');
  assert.equal(newDoc("c.ccnb", inC).language, undefined);
  assert.throws(
    () => decodeNotebook(text.replace('"c++"', '"rust"')),
    /language/,
  );
});

test("a C++ notebook is planned as C++, and its objects outlive a Free run", () => {
  const cells = [
    cell("declarations", "struct A {};"),
    cell("code", "#include <vector>\nstd::vector<int> list;"),
  ];
  const plan = (mode: "free" | "top-to-bottom") =>
    planNotebook(cells, undefined, [], mode, { language: "c++" }).source;
  assert.match(plan("free"), /#include <iostream>/);
  assert.match(plan("free"), /extern "C" .*clover_cell/);
  assert.match(plan("free"), /#line 1 "cell-2.cpp"\n#include <vector>/);
  // The end of the last step comes before or after the objects are destroyed.
  assert.match(plan("free"), /clover_cell\(2\);\n}/);
  assert.match(plan("top-to-bottom"), /\n}\n.*clover_cell\(2\);\nreturn/);
  assert.doesNotMatch(planNotebook(cells).source, /iostream|extern/);
  const run = new SessionRun({ count: 1, previous: [], livesOn: true });
  run.enter(0);
  assert.equal(run.hidden, false);
  run.enter(1);
  assert.equal(run.hidden, true);
});

test("a function in a code cell gets a hint, elsewhere it does not", () => {
  const problem = {
    line: 1,
    col: 1,
    severity: "error" as const,
    message: "function definition is not allowed here",
  };
  const [inCell, inFile] = explainCells([
    { ...problem, file: "cell-2.cpp" },
    { ...problem, file: "main.cpp" },
  ]);
  assert.match(inCell.hint!, /Declarations/);
  assert.equal(inFile.hint, undefined);
});
