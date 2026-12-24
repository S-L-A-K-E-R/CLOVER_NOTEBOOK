import { test } from "node:test";
import assert from "node:assert/strict";
import { coverSource } from "../src/runtime/coverage.ts";
import { byException, instrument } from "../src/runtime/instrument.ts";
import { profileSource } from "../src/runtime/profiler.ts";
import { unpack, watchSource } from "../src/runtime/watch.ts";

const source = `#include <vector>
constexpr int square(int n) { return n * n; }
template <class T> struct Box {
  T value;
  Box(T v) : value(v) {}
  T get() const { return value; }
};
int risky(int n) {
  if (n > 2) throw 1;
  return n;
}
int main() {
  std::vector<int> list{1, 2};
  auto twice = [](int x) { return x * 2; };
  for (int x : list) twice(x);
  if (int n = risky(1); n > 0) list.clear();
  if constexpr (sizeof(int) == 4) list.clear();
  try {
    risky(3);
  } catch (int error) {
    return error;
  }
}
`;

test("every function of a C++ file is measured, except those the compiler runs", () => {
  assert.deepEqual(
    profileSource(source, "main.cpp", false).sites.map((s) => s.fn),
    ["Box::Box", "Box::get", "risky", "main"],
  );
});

test("coverage counts lambdas, loops, conditions and handlers of C++", () => {
  const { code, sites } = coverSource(source, "main.cpp", false);
  const lines = new Set(sites.map((s) => s.line));
  for (const line of [5, 6, 8, 9, 10, 12, 13, 14, 15, 16, 17, 19, 20, 21])
    assert.ok(lines.has(line), `line ${line}`);
  assert.ok(!lines.has(2));
  assert.match(code, /extern "C"/);
  assert.match(
    code,
    /if \(int n = risky\(1\); __clover_cover\(\d+,!!\(n > 0\)\)\)/,
  );
  // The compiler needs this one as it is.
  assert.match(code, /if constexpr \(sizeof\(int\) == 4\)/);
});

test("the visualizer follows exceptions and the variables of C++", () => {
  const { code, sites, variables } = instrument(source, "main.cpp", false);
  const names = new Set(variables.map((v) => v.name));
  for (const name of ["list", "twice", "x", "n", "error"])
    assert.ok(names.has(name), name);
  assert.ok(sites.some((s) => s.snippet === "throw 1;" && s.kind === "Return"));
  assert.ok(sites.some((s) => s.snippet === byException));
  assert.ok(sites.some((s) => s.snippet === "catch (int error)"));
  assert.match(code, /__cxa_uncaught_exceptions/);
});

test("captured lists and numbers are told apart by the program", () => {
  const { variables } = watchSource(source, "main.cpp", false);
  const at = variables.findIndex((v) => v.name === "list");
  assert.ok(!variables[at].array && variables[at + 1].array);
  assert.deepEqual(
    unpack(variables, new Map([[at + 1, [5]]])).get("list"),
    [5],
  );
  assert.deepEqual(unpack(variables, new Map([[at, [5]]])).get("list"), 5);
});

test("a function that can't be read keeps its code, and the others are measured", () => {
  const code = `int main() {\n#if 1\n  return 0;\n#endif\n}\nint f() { return 1; }`;
  assert.deepEqual(
    coverSource(code, "main.cpp", false).sites.map((s) => s.line),
    [6, 6],
  );
  assert.throws(
    () => coverSource("int main() { return (; }", "main.cpp", false),
    /No functions/,
  );
});
