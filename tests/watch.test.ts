import { test } from "node:test";
import assert from "node:assert/strict";
import { expression, displayValue } from "../src/editor/expression.ts";
import {
  watchSource,
  watchCollector,
  unpack,
  type Values,
} from "../src/runtime/watch.ts";
import { cell } from "../src/model.ts";
import { planNotebook } from "../src/notebook.ts";

test("read-only arithmetic follows precedence, integer division, comparisons and array limits", () => {
  const values: Values = new Map<string, number | bigint | bigint[]>([
    ["n", 3n],
    ["a", [2n, 6n, 8n]],
    ["x", 0.5],
  ]);
  const read = (s: string) => expression(s)(values);
  assert.equal(read("a[n-1] + n * 2"), 14n);
  assert.equal(read("-8 / n"), -2n);
  assert.equal(read("n % 2 == 1"), 1n);
  assert.equal(read("(n+1)*x/2"), 1);
  assert.equal(displayValue(read("a")), "[2, 6, 8]");
  assert.throws(() => read("n / 0"), /zero/);
  for (const invalid of [
    "a[3]",
    "a[-1]",
    "n[0]",
    "n/0",
    "secret",
    "x%2",
    "n++",
    "--n",
    "n=4",
    "a.push(1)",
    "n; return",
    "getchar()",
    "*ptr",
    "++x",
    "1e309",
  ])
    assert.throws(() => read(invalid), invalid);
  assert.equal(values.get("n"), 3n);
});

test("capture avoids unreadable data, evaluates no user expression and honors shadowing", () => {
  const code =
    "int main(){ int i; int j; j=5; double v=2.5; int a[]={2,3}; volatile int b=3; int *p=&j; int matrix[2][2]={0}; return j-5; }";
  const probe = watchSource(code, "x.c", false);
  assert.deepEqual(
    [...new Set(probe.variables.map((v) => v.name))],
    ["j", "v", "a"],
  );
  const watch = watchCollector(probe.variables.length);
  watch.imports.watch_uint(0, -1n);
  watch.imports.watch_real(1, 2.5);
  watch.imports.watch_int(2, 2n);
  watch.imports.watch_int(2, 3n);
  const values = unpack(probe.variables, watch.values);
  assert.equal(values.get("j"), 18446744073709551615n);
  assert.deepEqual(values.get("a"), [2n, 3n]);
  assert.throws(
    () => watchSource("int main(){goto x; int n=5; x:return 0;}", "x.c", false),
    /goto/,
  );
  const { source } = planNotebook([
    cell("code", "int x=3; int y=4;"),
    cell("code", "int x;"),
  ]);
  assert.deepEqual(
    watchSource(source, "notebook.c", true).variables.map((v) => v.name),
    ["y"],
  );
});
