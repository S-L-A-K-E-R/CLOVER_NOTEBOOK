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

import { definition } from "../src/editor/definition.ts";
test("definition prefers local binding, then implementation over prototype, never text or ambiguous matches", () => {
  const file = newDoc(
    "app.c",
    "int sum(int);\nint f(){int n=3; return sum(n);}\n// sum",
  );
  const impl = newDoc("impl.c", "int sum(int n){return n;}");
  const scope = [file, impl];
  assert.equal(
    definition(file, file.id, file.source.indexOf("sum(n"), scope)?.doc,
    impl,
  );
  assert.equal(
    definition(file, file.id, file.source.indexOf("n)"), scope)?.col,
    13,
  );
  assert.equal(
    definition(file, file.id, file.source.lastIndexOf("sum"), scope),
    undefined,
  );
  assert.throws(
    () =>
      definition(file, file.id, 4, [...scope, newDoc("dup.c", impl.source)]),
    /Multiple/,
  );
});

test("data excludes longer names and accepts a name used in a separate function or block", () => {
  const src = [
    "int a(int data) { int data_format=3; {int total=0; total++;}",
    'puts("data"); /* data */ return data + data_format + sizeof(data); }',
    "int b(int total) { int data=total; return data; }",
  ];
  const doc = newDoc("vars.c", src.join("\n"));
  const plan = prepareRename(
    doc,
    doc.id,
    doc.source.indexOf("sizeof(data)") + 8,
  );
  assert.equal(
    plan.apply("total").source,
    [
      "int a(int total) { int data_format=3; {int total=0; total++;}",
      'puts("data"); /* data */ return total + data_format + sizeof(total); }',
      src[2],
    ].join("\n"),
  );
  assert.throws(() => plan.apply("data_format"), /duplicate/);
});

test("loop and sibling block bindings can share the new name", () => {
  const doc = newDoc(
    "loop.c",
    "int f(int data){ for(int data=0; data<3; ++data) {data++;} for(int i=1;i<2;++i){} return data; }",
  );
  const plan = prepareRename(doc, doc.id, doc.source.indexOf("++data") + 2);
  assert.equal(
    plan.apply("i").source,
    "int f(int data){ for(int i=0; i<3; ++i) {i++;} for(int i=1;i<2;++i){} return data; }",
  );
});

test("reject same-scope duplicates and capture in either direction, including unresolved calls", () => {
  for (const src of [
    "void f(int data){int total;}",
    "void f(int total){int data;}",
    "void f(int data){{int total;data++;}}",
    "int total; void f(int data){total++;}",
    "void f(int data){total();}",
    "void f(){int data;int total;}",
    "int data; int total;",
  ]) {
    const doc = newDoc("x.c", src);
    assert.throws(
      () => prepareRename(doc, doc.id, src.indexOf("data")).apply("total"),
      /duplicate|reference/,
      src,
    );
  }
});

test("array bounds use the outer variable and pointer qualifiers preserve the declarator", () => {
  const src =
    "void f(int data){ int * const p=&data; {int data[data]; data[0]=*p;} }";
  const doc = newDoc("x.c", src);
  assert.equal(
    prepareRename(doc, doc.id, src.indexOf("data")).apply("n").source,
    "void f(int n){ int * const p=&n; {int data[n]; data[0]=*p;} }",
  );
  assert.equal(
    prepareRename(doc, doc.id, src.indexOf("p=")).apply("ptr").source,
    "void f(int data){ int * const ptr=&data; {int data[data]; data[0]=*ptr;} }",
  );
});

test("notebook refactor follows declarations, shadows, and capture across cells", () => {
  const doc = newDoc("symbols.ccnb");
  doc.cells = [
    cell("declarations", "int total; int f(int value){return value;}"),
    cell("code", "int data=42; int data_format=0;"),
    cell("code", "total += data;"),
    cell("code", "int data=1; data++;"),
    cell("markdown", "data"),
  ];
  const plan = prepareRename(doc, doc.cells[2].id, 10);
  assert.throws(() => plan.apply("total"), /reference/);
  assert.deepEqual(
    plan.apply("value").cells?.map((c) => c.source),
    [
      doc.cells[0].source,
      "int value=42; int data_format=0;",
      "total += value;",
      doc.cells[3].source,
      "data",
    ],
  );
});
