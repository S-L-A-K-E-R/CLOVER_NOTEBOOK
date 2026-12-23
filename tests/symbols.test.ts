import test from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc, type Doc } from "../src/model.ts";
import { loadLibraryFunctions } from "../src/editor/signatures.ts";
import { prepareRename } from "../src/editor/symbols.ts";

test("rename only a bound parameter, preserving fields, strings and loop shadows", () => {
  const src =
    'int f(int x){ struct T s={.x=x}; /* x */ puts("x"); for(int x=0;x<3;++x) s.x=x; return x+s.x; }';
  const doc = newDoc("x.c", src);
  const plan = prepareRename(doc, doc.id, src.indexOf("return x") + 7);
  assert.equal(
    plan.apply("value")[0].source,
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
    plan.apply("value")[0].cells?.map((c) => c.source),
    ["int value=3;", "x", "value++;", "int x=4;", "x--;"],
  );
});
test("rename functions across prototypes, recursion and calls", () => {
  const src =
    "int f(int); int f(int n){return n ? f(n-1) : 0;} int main(){return f(3);}";
  const doc = newDoc("x.c", src);
  assert.equal(
    prepareRename(doc, doc.id, 4).apply("count")[0].source,
    src.replaceAll("f(", "count("),
  );
});

import { definition } from "../src/editor/definition.ts";

await loadLibraryFunctions();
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
    plan.apply("total")[0].source,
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
    plan.apply("i")[0].source,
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
    prepareRename(doc, doc.id, src.indexOf("data")).apply("n")[0].source,
    "void f(int n){ int * const p=&n; {int data[n]; data[0]=*p;} }",
  );
  assert.equal(
    prepareRename(doc, doc.id, src.indexOf("p=")).apply("ptr")[0].source,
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
    plan.apply("value")[0].cells?.map((c) => c.source),
    [
      doc.cells[0].source,
      "int value=42; int data_format=0;",
      "total += value;",
      doc.cells[3].source,
      "data",
    ],
  );
});

// A notebook shaped like real use: every cell ends without a newline.
function notebook() {
  const doc = newDoc("aoc.ccnb");
  doc.cells = [
    cell("declarations", '#include <stdio.h>\n#define INPUT "INPUT.txt"'),
    cell(
      "declarations",
      "typedef struct list { int *values; size_t size; } list;\nint total = 0;",
    ),
    cell(
      "declarations",
      "list load(const char *path){ total++; return (list){0}; }",
    ),
    cell("code", "#include <stdlib.h>"),
    cell("code", 'list data = load(INPUT); // INPUT\nputs("INPUT");'),
    cell("markdown", "INPUT total"),
    cell("code", 'printf("%d %zu", total, data.size);'),
  ];
  return doc;
}
function rename(
  doc: Doc,
  from: string,
  to: string,
  cellIndex = -1,
  files: Doc[] = [],
) {
  const part = cellIndex < 0 ? doc : doc.cells![cellIndex];
  const next = prepareRename(
    doc,
    part.id,
    part.source.indexOf(from),
    files,
  ).apply(to)[0];
  return next.cells?.map((c) => c.source) ?? next.source;
}

test("notebook cells may end with a directive", () => {
  const before = notebook().cells!.map((c) => c.source);
  const globals = rename(notebook(), "total", "sum", 6) as string[];
  assert.equal(globals[1], before[1].replace("total", "sum"));
  assert.equal(globals[2], before[2].replace("total", "sum"));
  assert.equal(globals[6], before[6].replace("total", "sum"));
  assert.equal(globals[5], before[5]);
  const local = rename(notebook(), "data", "numbers", 4) as string[];
  assert.equal(local[6], 'printf("%d %zu", total, numbers.size);');
});

test("rename a #define from its definition or a use, in every cell", () => {
  const before = notebook().cells!.map((c) => c.source);
  for (const [name, index] of [
    ["INPUT", 0],
    ["INPUT", 4],
  ] as const) {
    const after = rename(notebook(), name, "SOURCE", index) as string[];
    assert.equal(after[0], '#include <stdio.h>\n#define SOURCE "INPUT.txt"');
    assert.equal(
      after[4],
      'list data = load(SOURCE); // INPUT\nputs("INPUT");',
    );
    assert.deepEqual(
      after.filter((_, i) => i !== 0 && i !== 4),
      before.filter((_, i) => i !== 0 && i !== 4),
    );
  }
  assert.throws(() => rename(notebook(), "INPUT", "total", 0), /already used/);
});

test("a syntax error does not hide names, but blocks a new name nearby", () => {
  const doc = notebook();
  doc.cells!.push(cell("code", "int broken = ;; ) stray total"));
  assert.equal(
    (rename(doc, "total", "sum", 1) as string[])[7],
    "int broken = ;; ) stray sum",
  );
  assert.throws(() => rename(doc, "data", "stray", 4), /could not read/);
  // Two meanings of "total" make the unreadable one a guess.
  doc.cells!.push(cell("code", "{ int total = 1; total++; }"));
  assert.throws(() => rename(doc, "total", "sum", 1), /unreadable.*cell 8/);
  assert.equal((rename(doc, "data", "numbers", 4) as string[]).length, 9);
});

test("rename macros through conditions, other macros and types", () => {
  const src = [
    "#ifndef SIZE",
    "#define SIZE 3 /* SIZE */",
    "#endif",
    "#define AREA(SIZE_X) \\",
    "  ((SIZE_X) * SIZE)",
    "#define REAL double",
    "#if defined(SIZE) && SIZE > 2",
    "REAL grid[SIZE];",
    "#endif",
    "int main(void){ return AREA(SIZE) + sizeof(REAL); }",
  ].join("\n");
  const doc = newDoc("m.c", src);
  assert.equal(
    rename(doc, "SIZE", "N"),
    src.replace(/\bSIZE\b(?! \*\/)/g, "N"),
  );
  assert.equal(rename(doc, "AREA", "area"), src.replaceAll("AREA", "area"));
  assert.equal(rename(doc, "REAL", "real"), src.replaceAll("REAL", "real"));
  assert.throws(() => rename(doc, "SIZE", "SIZE_X"), /already used/);
  assert.equal(rename(doc, "SIZE_X", "n"), src.replaceAll("SIZE_X", "n"));
  assert.throws(() => rename(doc, "SIZE_X", "SIZE"), /already used/);
});

test("macro parameters keep their own name when another macro shares it", () => {
  const doc = newDoc(
    "m.c",
    "#define X 1\n#define TWICE(X) (X+X)\nint a=TWICE(X);",
  );
  assert.equal(
    rename(doc, "X", "ONE"),
    "#define ONE 1\n#define TWICE(X) (X+X)\nint a=TWICE(ONE);",
  );
});

test("macros follow headers, and refuse a spelling that matters", () => {
  assert.throws(
    () => rename(newDoc("m.c", "#define NDEBUG"), "NDEBUG", "x"),
    /library/,
  );
  const pasted = newDoc("m.c", "#define A 1\n#define J(x) x##A\nint b=A;");
  assert.throws(() => rename(pasted, "A", "B"), /##/);
  const main = newDoc("main.c", '#define MODE 1\n#include "m.h"\nint a=MODE;');
  const header = newDoc("m.h", "#ifdef MODE\nint b;\n#endif");
  const other = newDoc("other.c", "#define MODE 2");
  const user = newDoc("user.c", '#define MODE 3\n#include "m.h"');
  const all = [main, header, user, other];
  assert.deepEqual(
    prepareRename(main, main.id, 8, all)
      .apply("KIND")
      .map((f) => [f.name, f.source]),
    [
      ["main.c", '#define KIND 1\n#include "m.h"\nint a=KIND;'],
      ["m.h", "#ifdef KIND\nint b;\n#endif"],
      ["user.c", '#define KIND 3\n#include "m.h"'],
    ],
  );
  assert.match(
    rename(main, "MODE", "KIND", -1, [main, other]) as string,
    /KIND 1/,
  );
});

test("rename a variable that a macro uses by where the macro expands", () => {
  const single = newDoc(
    "m.c",
    "#define DO x++\nint x=0;\nint main(){DO; return x;}",
  );
  assert.equal(
    rename(single, "x=", "count"),
    single.source.replace(/\bx\b/g, "count"),
  );
  const shadowed = newDoc(
    "m.c",
    "#define DO x++\nint x=0;\nint f(int x){return DO;}",
  );
  // DO only ever touches the parameter here.
  assert.equal(
    rename(shadowed, "x=", "count"),
    "#define DO x++\nint count=0;\nint f(int x){return DO;}",
  );
  // DO would change the local instead of the global.
  const capture = newDoc(
    "m.c",
    "#define DO x++\nint x=0;\nint f(int y){DO; return y;}",
  );
  assert.throws(() => rename(capture, "x=", "y"), /change which symbol/);
  const unrelated = newDoc(
    "m.c",
    '#include <time.h>\n#define SQ(x) ((x)*(x))\n#define FILE_NAME "x"\nint f(int x){return SQ(x);}\nint g(int x){return x;}',
  );
  assert.match(
    rename(unrelated, "x){return SQ", "n") as string,
    /f\(int n\)\{return SQ\(n\);\}\nint g\(int x\)/,
  );
});

test("definition follows macros in this document and in workspace headers", () => {
  const book = notebook();
  const hit = definition(
    book,
    book.cells![4].id,
    book.cells![4].source.indexOf("INPUT"),
    [],
  );
  assert.deepEqual([hit?.cell, hit?.line, hit?.col], [book.cells![0].id, 2, 9]);
  const header = newDoc("limits.h", "#define LIMIT 3");
  const main = newDoc("main.c", "int a = LIMIT;");
  assert.equal(definition(main, main.id, 9, [main, header])?.doc, header);
});
