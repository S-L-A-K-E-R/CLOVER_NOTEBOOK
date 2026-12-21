import test from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc } from "../src/model.ts";
import { prepareRename } from "../src/editor/symbols.ts";

test("rename only a bound parameter, preserving fields, strings and loop shadows", () => {
  const src =
    'int f(int x){ struct T s={.x=x}; /* x */ puts("x"); for(int x=0;x<3;++x) s.x=x; return x+s.x; }';
  const doc = newDoc("x.c", src);
  const plan = prepareRename(doc, doc.id, src.indexOf("return x") + 7);
  assert.equal(
    plan.apply("value").source,
    'int f(int value){ struct T s={.x=value}; /* x */ puts("x"); for(int x=0;x<3;++x) s.x=x; return value+s.x; }',
  );
  for (const name of ["s", "int", "1x", "two words", "__internal"])
    assert.throws(() => plan.apply(name));
});
test("rename through notebook scopes stops at a redeclaration", () => {
  const doc = newDoc("t.ccnb");
  doc.cells = [
    cell("code", "int x=3;"),
    cell("markdown", "x"),
    cell("code", "x++;"),
    cell("code", "int x=4;"),
    cell("code", "x--;"),
  ];
  const plan = prepareRename(doc, doc.cells[2].id, 0);
  assert.deepEqual(
    plan.apply("value").cells?.map((c) => c.source),
    ["int value=3;", "x", "value++;", "int x=4;", "x--;"],
  );
});
test("rename functions across prototypes, recursion and calls, reject macros", () => {
  const src =
    "int f(int); int f(int n){return n ? f(n-1) : 0;} int main(){return f(3);}";
  const doc = newDoc("x.c", src);
  assert.equal(
    prepareRename(doc, doc.id, 4).apply("count").source,
    src.replaceAll("f(", "count("),
  );
  const macro = newDoc("macro.c", "#define DO x++\nint x=0;");
  assert.throws(
    () => prepareRename(macro, macro.id, macro.source.indexOf("x=")),
    /preprocessor/,
  );
});
