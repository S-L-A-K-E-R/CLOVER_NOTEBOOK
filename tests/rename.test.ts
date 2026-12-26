import test from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc, type Doc } from "../src/model.ts";
import { definition } from "../src/editor/definition.ts";
import { loadLibraryFunctions } from "../src/editor/signatures.ts";
import { prepareRename, symbolAt } from "../src/editor/symbols.ts";

await loadLibraryFunctions();

// "|" marks the caret. Returns every file after the rename, by name.
function rename(sources: Record<string, string>, next: string) {
  const files: Doc[] = [];
  let caret: [Doc, number] | undefined;
  for (const [name, text] of Object.entries(sources)) {
    const at = text.indexOf("|");
    const doc = newDoc(name, at < 0 ? text : text.replace("|", ""));
    if (at >= 0) caret = [doc, at];
    files.push(doc);
  }
  const [doc, at] = caret!;
  const changed = prepareRename(doc, doc.id, at, files).apply(next);
  return files.map((f) => (changed.find((c) => c.id === f.id) ?? f).source);
}
const one = (source: string, next: string) =>
  rename({ "m.c": source }, next)[0];

test("a field changes only in its own structure", () => {
  const source = [
    "struct a { int |size; }; struct b { int size; };",
    "struct pair { struct a left; struct b right; };",
    "int f(struct a *p, struct b q, struct pair s[2]) {",
    "  int size = p->size + q.size + (*p).size;",
    "  struct a t[] = { { .size = 1 }, [1].size = 2 };",
    "  struct pair u = { .left = { .size = 3 }, .right.size = 4 };",
    "  return s[1].left.size + s->right.size + ((struct a *)p)->size + size;",
    "}",
  ].join("\n");
  assert.equal(
    one(source, "count"),
    [
      "struct a { int count; }; struct b { int size; };",
      "struct pair { struct a left; struct b right; };",
      "int f(struct a *p, struct b q, struct pair s[2]) {",
      "  int size = p->count + q.size + (*p).count;",
      "  struct a t[] = { { .count = 1 }, [1].count = 2 };",
      "  struct pair u = { .left = { .count = 3 }, .right.size = 4 };",
      "  return s[1].left.count + s->right.size + ((struct a *)p)->count + size;",
      "}",
    ].join("\n"),
  );
});

test("fields of unnamed members, function results and offsetof", () => {
  assert.equal(
    one(
      "typedef struct { union { int |a; float b; }; } T; T *make(void);\nunsigned long n = offsetof(T, a); int f(T t){ return make()->a + t.a; }",
      "whole",
    ),
    "typedef struct { union { int whole; float b; }; } T; T *make(void);\nunsigned long n = offsetof(T, whole); int f(T t){ return make()->whole + t.whole; }",
  );
});

test("a field with an unknown owner is refused only when it is ambiguous", () => {
  const use = "int f(void *v){ return get(v)->size; }";
  assert.equal(
    one("struct a { int |size; };\n" + use, "n"),
    "struct a { int n; };\nint f(void *v){ return get(v)->n; }",
  );
  assert.throws(
    () => one("struct a { int |size; }; struct b { int size; };\n" + use, "n"),
    /which structure.*m\.c, line 2/,
  );
});

test("a structure, its typedef of the same name and all uses change together", () => {
  assert.equal(
    one(
      "typedef struct item { struct item *next; } item;\nint item_count; |item *f(struct item *p){ item x; return (item *)p + sizeof(item); }",
      "node",
    ),
    "typedef struct node { struct node *next; } node;\nint item_count; node *f(struct node *p){ node x; return (node *)p + sizeof(node); }",
  );
  // Different names stay two symbols.
  assert.equal(
    one(
      "typedef struct |item_s { int a; } item; item x; struct item_s y;",
      "s",
    ),
    "typedef struct s { int a; } item; item x; struct s y;",
  );
});

test("tags, variables and fields of one name do not mix", () => {
  const source =
    "struct data { int data; }; int f(void){ struct data data = { .data = 1 }; return data.data; }";
  assert.equal(
    one(source.replace("{ int data", "{ int |data"), "n"),
    "struct data { int n; }; int f(void){ struct data data = { .n = 1 }; return data.n; }",
  );
  assert.equal(
    one(source.replace("data data =", "data |data ="), "n"),
    "struct data { int data; }; int f(void){ struct data n = { .data = 1 }; return n.data; }",
  );
});

test("unions, enums, enum values and labels", () => {
  assert.equal(
    one("union |u { int a; }; union u x;", "v"),
    "union v { int a; }; union v x;",
  );
  assert.equal(
    one("enum |color { RED }; enum color c = RED;", "shade"),
    "enum shade { RED }; enum shade c = RED;",
  );
  assert.equal(
    one(
      "enum { RED, NEXT = RED + 1 }; int a[RED+1]; int f(int c){ switch(c){ case |RED: return 1; } return 0; }",
      "FIRST",
    ),
    "enum { FIRST, NEXT = FIRST + 1 }; int a[FIRST+1]; int f(int c){ switch(c){ case FIRST: return 1; } return 0; }",
  );
  assert.equal(
    one(
      "int f(int end){ goto |end; end: return end; } int g(){ end: goto end; }",
      "out",
    ),
    "int f(int end){ goto out; out: return end; } int g(){ end: goto end; }",
  );
});

test("C that is not C++ is read correctly", () => {
  assert.equal(
    one(
      "int f(int |new, char *const *restrict class){ int a = 2; a * new; return (new) + sizeof new; }",
      "n",
    ),
    "int f(int n, char *const *restrict class){ int a = 2; a * n; return (n) + sizeof n; }",
  );
  assert.equal(
    one("int f(a, b) int |a; int b; { return a + b; }", "x"),
    "int f(x, b) int x; int b; { return x + b; }",
  );
});

test("a header's names change in every file that includes it", () => {
  const files = {
    "list.h":
      "#pragma once\nstruct list { int |size; };\nint list_size(struct list *l);",
    "list.c":
      '#include "list.h"\nint list_size(struct list *l){ return l->size; }',
    "main.c":
      '#include "list.h"\nstruct mine { int size; };\nint main(void){ struct list l = { .size = 1 }; struct mine m = { .size = 2 }; return l.size + m.size; }',
    "other.c": "struct list { int size; }; int main(void){ return 0; }",
  };
  const after = rename(files, "count");
  assert.equal(after[0], files["list.h"].replace("|size", "count"));
  assert.equal(after[1], files["list.c"].replace("->size", "->count"));
  assert.equal(
    after[2],
    files["main.c"]
      .replace("l = { .size", "l = { .count")
      .replace("l.size", "l.count"),
  );
  assert.equal(after[3], files["other.c"]);
});

test("headers in folders are found like Clang finds them", () => {
  const after = rename(
    {
      "src/lib/a.h": "struct a { int |x; };",
      "src/main.c": '#include "lib/a.h"\nint f(struct a *p){ return p->x; }',
      "src/lib/b.c":
        '#include "../lib/a.h"\nint g(struct a *p){ return p->x; }',
      "main.c": '#include "a.h"\nint h(struct a *p){ return p->x; }',
    },
    "y",
  );
  assert.match(after[1], /p->y/);
  assert.match(after[2], /p->y/);
  // Not found from here, so this is another program.
  assert.match(after[3], /p->x/);
});

test("linked functions change across files, private and unrelated ones do not", () => {
  assert.deepEqual(
    rename(
      {
        "a.c": "int |total(void){ return 1; }",
        "b.c": "int total(void);\nint main(void){ return total(); }",
        "c.c": "static int total(void){ return 2; }",
        "d.c": "int total(void){ return 3; } int main(void){ return total(); }",
      },
      "sum",
    ).slice(0, 3),
    [
      "int sum(void){ return 1; }",
      "int sum(void);\nint main(void){ return sum(); }",
      "static int total(void){ return 2; }",
    ],
  );
  assert.throws(
    () =>
      rename(
        { "a.c": "int |a(void){return 1;}", "b.c": "int b(void){return 2;}" },
        "b",
      ),
    /other files can use/,
  );
  assert.throws(() => one("int |a(void){return 1;}", "malloc"), /C library/);
  assert.throws(
    () => one('int f(void){ return |puts("x"); }', "p"),
    /not declared/,
  );
});

test("notebooks share structures between cells and with headers", () => {
  const header = newDoc("point.h", "struct point { int x; };");
  const book = newDoc("p.ccnb");
  book.cells = [
    cell(
      "declarations",
      '#include "point.h"\ntypedef struct { int x; } other;',
    ),
    cell("code", "struct point p = { .x = 1 };\nother o = { .x = 2 };"),
    cell("markdown", "p.x"),
    cell("code", 'printf("%d", p.x + o.x);'),
  ];
  const at = book.cells[3].source.indexOf("x +");
  const changed = prepareRename(book, book.cells[3].id, at, [
    book,
    header,
  ]).apply("col");
  assert.deepEqual(
    changed.find((d) => d.cells)!.cells!.map((c) => c.source),
    [
      book.cells[0].source,
      "struct point p = { .col = 1 };\nother o = { .x = 2 };",
      "p.x",
      'printf("%d", p.col + o.x);',
    ],
  );
  assert.equal(
    changed.find((d) => !d.cells)!.source,
    "struct point { int col; };",
  );
});

test("names are followed through macros", () => {
  assert.equal(
    one(
      "#define EACH(it, l) for (struct n *it = (l)->head; it; it = it->next)\n#define GET(p, f) ((p)->f)\n#define SKIP(x)\nstruct n { struct n *|next; int v; }; struct l { struct n *head; int next; };\nint f(struct l *l){ EACH(i, l) SKIP(i->next); return GET(l->head, next) != 0 || GET(l, next); }",
      "link",
    ),
    "#define EACH(it, l) for (struct n *it = (l)->head; it; it = it->link)\n#define GET(p, f) ((p)->f)\n#define SKIP(x)\nstruct n { struct n *link; int v; }; struct l { struct n *head; int next; };\nint f(struct l *l){ EACH(i, l) SKIP(i->link); return GET(l->head, link) != 0 || GET(l, next); }",
  );
  assert.throws(
    () =>
      one(
        "#define F(n) int n##_get(void){ return 1; }\nF(a)\nint x(void){ return |a_get(); }",
        "b",
      ),
    /##/,
  );
});

test("both sides of a condition change", () => {
  const source =
    "#ifdef FAST\nint |mode = 1;\n#else\nint mode = 2;\n#endif\n#if 0\nmode isn't C\n#endif\nint f(void){ return mode; }";
  assert.equal(
    one(source, "level"),
    source.replace("|", "").replaceAll("mode", "level"),
  );
});

test("a new name must not collide in its own namespace", () => {
  assert.throws(() => one("struct s { int |a; int b; };", "b"), /duplicate/);
  assert.throws(
    () =>
      one(
        "struct s { int |a; struct { int b; }; }; int f(struct s *p){ return p->a + p->b; }",
        "b",
      ),
    /duplicate/,
  );
  assert.throws(
    () => one("struct |a { int x; }; struct b { int y; };", "b"),
    /duplicate/,
  );
  assert.throws(
    () => one("#define b 1\nstruct s { int |a; };", "b"),
    /already used/,
  );
  assert.equal(
    one("struct |a { int b; }; int b;", "b"),
    "struct b { int b; }; int b;",
  );
});

test("broken or hostile code fails cleanly", () => {
  const bombs = [
    "(".repeat(20000),
    "{".repeat(20000),
    "#define A A A\n#define B A A A\nint y = B;",
    "struct s { struct s s; }; struct s x = { 1, 2 };",
  ];
  for (const bomb of bombs)
    assert.match(one("int |first;\n" + bomb, "second"), /^int second;/);
  const doubled = Array.from(
    { length: 30 },
    (_, i) => `#define X${i + 1} X${i} X${i}`,
  );
  assert.throws(
    () =>
      one(
        ["int |first;", "#define X0 y", ...doubled, "int y = X30;"].join("\n"),
        "z",
      ),
    /too much code/,
  );
});

test("definition and references work for types and fields across files", () => {
  const header = newDoc("s.h", "struct s {\n  int size;\n};");
  const main = newDoc(
    "main.c",
    '#include "s.h"\nint f(struct s *p){ return p->size; }',
  );
  const files = [main, header];
  const at = main.source.indexOf("size");
  const hit = definition(main, main.id, at, files);
  assert.deepEqual([hit?.doc, hit?.line, hit?.col], [header, 2, 7]);
  assert.equal(symbolAt(main, main.id, at, files).occurrences.length, 2);
});

test("a function that C23 added can be the user's own", () => {
  assert.equal(
    one(
      "int po|wn(int a, int n){return a*n;} int b(void){return pown(1,2);}",
      "times",
    ),
    "int times(int a, int n){return a*n;} int b(void){return times(1,2);}",
  );
  assert.equal(
    one("int a|b(void){return 1;}", "pown"),
    "int pown(void){return 1;}",
  );
});

test("a rename reaches every file that finds the header in the include folder", () => {
  assert.deepEqual(
    rename(
      {
        "include/list.h": "int size(void);\n",
        "src/list.c": '#include "list.h"\nint |size(void) { return 1; }\n',
        "src/main.c": "#include <list.h>\nint main(void) { return size(); }\n",
      },
      "count",
    ),
    [
      "int count(void);\n",
      '#include "list.h"\nint count(void) { return 1; }\n',
      "#include <list.h>\nint main(void) { return count(); }\n",
    ],
  );
});
