import { test } from "node:test";
import assert from "node:assert/strict";
import { profiler, profileSource } from "../src/runtime/profiler.ts";
import { planNotebook } from "../src/notebook.ts";
import { cell } from "../src/model.ts";
test("recursive inclusive times overlap but self time counts once and excludes waits", () => {
  let t = 0;
  const p = profiler(3, () => t);
  const { profile_enter: enter, profile_leave: leave } = p.imports;
  enter(0);
  t = 4;
  enter(1);
  t = 5;
  enter(1);
  t = 6;
  p.pause();
  t = 106;
  p.resume();
  t = 108;
  leave(1);
  t = 110;
  leave(1);
  t = 112;
  leave(0);
  assert.deepEqual(p.finish(), {
    incomplete: false,
    timings: [
      { calls: 1, total: 12, self: 6 },
      { calls: 2, total: 9, self: 6 },
      { calls: 0, total: 0, self: 0 },
    ],
  });
});
test("exit without unwinding retains partial timings and marks the report", () => {
  let t = 0;
  const p = profiler(1, () => t);
  p.imports.profile_enter(0);
  t = 2;
  assert.deepEqual(p.finish(), {
    incomplete: true,
    timings: [{ calls: 1, total: 2, self: 2 }],
  });
});
test("each thread has calls of its own, which take no time while others run", () => {
  let t = 0;
  const p = profiler(2, () => t);
  const { profile_enter: enter, profile_leave: leave } = p.imports;
  enter(0);
  t = 3;
  p.turn(7);
  enter(1);
  t = 5;
  p.turn(0);
  t = 6;
  p.turn(7);
  t = 10;
  leave(1);
  p.turn(0);
  t = 11;
  leave(0);
  assert.deepEqual(p.finish(), {
    incomplete: false,
    timings: [
      { calls: 1, total: 5, self: 5 },
      { calls: 1, total: 6, self: 6 },
    ],
  });
});
test("profile notebook functions retain physical cell and line positions", () => {
  const { source } = planNotebook([
    cell("markdown", "test"),
    cell("declarations", "\nint twice(int x){return x*2;}"),
    cell("code", "twice(2);"),
  ]);
  assert.deepEqual(profileSource(source, "notebook.c", true).sites, [
    { fn: "twice", line: 2, cell: 1 },
    { fn: "main", line: 0, cell: -1 },
  ]);
});
