import { newDoc } from "../src/model.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cell } from "../src/model.ts";
import { planNotebook } from "../src/notebook.ts";
import { instrument } from "../src/runtime/instrument.ts";
import { playback, recorder } from "../src/runtime/recording.ts";

test("probes only read supported initialized values and respect block shadowing", () => {
  const { code, variables } = instrument(
    `int main(void) {
    int a = 1;
    volatile int v = 2;
    int *p = &a;
    { int a; a = 4; }
    a++;
    return a;
  }`,
    "main.c",
    false,
  );
  assert.deepEqual(
    variables.map((v) => v.name),
    ["a", "a"],
  );
  assert.match(
    code,
    /int a;__cv_step\(\d+\); a = 4;__cv_step\(\d+\);__cv_watch\(1,a\);/,
  );
  assert.match(code, /a\+\+;__cv_step\(\d+\);__cv_watch\(0,a\);/);
  assert.doesNotMatch(code, /__cv_watch\(\d+,[vp]\)/);
});

test("notebook markers stay hidden and declaration functions keep physical coordinates", () => {
  const { source } = planNotebook([
    cell("markdown", "# Example"),
    cell("declarations", "int twice(int x) {\nreturn 2*x;\n}"),
    cell("code", "#include <stdio.h>\nint x=twice(3);"),
    cell("code", "x++;"),
  ]);
  const { sites } = instrument(source, "notebook.c", true);
  assert.deepEqual(
    sites.filter((s) => s.line).map((s) => [s.kind, s.cell, s.line]),
    [
      ["Call", 1, 1],
      ["Return", 1, 3],
      ["Return", 1, 2],
      ["After", 2, 2],
      ["After", 3, 1],
    ],
  );
});

test("unsafe control flow and large sources fail before compilation", () => {
  assert.throws(
    () =>
      instrument(
        "int main(){ goto done; int x=1; done: return 0; }",
        "main.c",
        false,
      ),
    /goto/,
  );
  assert.throws(
    () => instrument("#if 0\nint x;\n#endif", "main.c", false),
    /conditional/,
  );
  assert.throws(() => instrument(" ".repeat(131073), "main.c", false), /128/);
});

test("recording preserves unsigned precision and stops on a complete step", () => {
  const { imports, data } = recorder();
  imports.step(0);
  imports.positive(0, -1n);
  assert.deepEqual(data.samples[0].values.get(0), ["18446744073709551615"]);
  for (let i = 1; i < 2000; i++) {
    imports.step(i);
    imports.integer(1, BigInt(i));
  }
  assert.equal(data.truncated, true);
  assert.equal(data.samples.length, 1500);
  assert.deepEqual(data.samples.at(-1)?.values.get(1), ["1499"]);
  const limit = recorder();
  limit.imports.step(0);
  limit.imports.step(1);
  for (let i = 0; i < 64001; i++) limit.imports.real(1, 0.5);
  assert.equal(limit.data.truncated, true);
  assert.equal(limit.data.samples.length, 1);
});

test("each thread has calls and values of its own", () => {
  const site = (kind: "Call" | "After" | "Return", fn: string) => ({
    kind,
    fn,
    line: 1,
    cell: -1,
    snippet: "",
  });
  const sites = [
    site("Call", "main"),
    site("Call", "work"),
    site("After", "work"),
    site("Return", "work"),
    site("Return", "main"),
  ];
  const { imports, data, turn } = recorder();
  const steps: [number, number][] = [
    [0, 0],
    [0, 1],
    [41, 1],
    [0, 2],
    [41, 2],
    [0, 3],
    [41, 3],
    [0, 4],
  ];
  for (const [thread, step] of steps) {
    turn(thread);
    imports.step(step);
    imports.integer(0, BigInt(thread));
  }
  const view = playback(
    newDoc("a.cpp"),
    { sites, variables: [] } as never,
    data,
  );
  assert.equal(view.threads, 2);
  assert.deepEqual(
    view.steps.map(({ thread, caller }) => [thread, caller?.fn]),
    [
      [1, undefined],
      [1, "main"],
      [2, undefined],
      [1, "main"],
      [2, undefined],
      [1, "main"],
      [2, undefined],
      [1, undefined],
    ],
  );
  assert.deepEqual(view.steps[4].previous?.get(0), ["41"]);
});
