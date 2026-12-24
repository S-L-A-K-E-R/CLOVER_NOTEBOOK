import test from "node:test";
import assert from "node:assert/strict";
import { cell, newDoc, type Doc } from "../src/model.ts";
import {
  clangSymbolAt,
  prepareClangRename,
} from "../src/editor/clangSymbols.ts";
import { definitionOf } from "../src/editor/definition.ts";
import { loadLibraryFunctions } from "../src/editor/signatures.ts";
import { startClang } from "./clang.ts";

await loadLibraryFunctions();
const { understand } = await startClang();

// "|" marks the caret.
function open(sources: Record<string, string>) {
  const files: Doc[] = [];
  let caret: [Doc, number] | undefined;
  for (const [name, text] of Object.entries(sources)) {
    // "||" is an operator.
    const at = text.search(/(?<!\|)\|(?!\|)/);
    const doc = newDoc(
      name,
      at < 0 ? text : text.slice(0, at) + text.slice(at + 1),
    );
    if (at >= 0) caret = [doc, at];
    files.push(doc);
  }
  const [doc, at] = caret!;
  return { files, doc, at };
}
async function rename(sources: Record<string, string>, next: string) {
  const { files, doc, at } = open(sources);
  const plan = await prepareClangRename(doc, doc.id, at, files, understand);
  const changed = await plan.apply(next);
  return files.map((f) => (changed.find((c) => c.id === f.id) ?? f).source);
}
// Marks what changed: [new name] in place of every rename.
async function changes(sources: Record<string, string>) {
  const after = await rename(sources, "NEXT");
  return after.map((source) => source.replace(/\bNEXT\b/g, "@"));
}
const one = async (source: string) => (await changes({ "m.cpp": source }))[0];

test("a class changes with its constructors, in every file", async () => {
  const header = `#pragma once
namespace geo {
struct Shape { virtual ~Shape() = default; virtual double area() const = 0; };
struct Circle : Shape {
  double r;
  Circle(double r);
  Circle(const Circle &) = default;
  ~Circle();
  double area() const override;
};
}
`;
  const source = `#include "shape.hpp"
geo::Circle::Circle(double r) : r(r) {}
geo::Circle::~Circle() {}
double geo::Circle::area() const { return r * r; }
`;
  const main = `#include "shape.hpp"
using geo::Circle;
int main() { Ci|rcle c(2); geo::Shape &s = c; return s.area() + sizeof(Circle); }
`;
  const all = { "shape.hpp": header, "shape.cpp": source, "main.cpp": main };
  assert.deepEqual(await changes(all), [
    header.replaceAll("Circle", "@"),
    source.replaceAll("Circle", "@"),
    main.replace("|", "").replaceAll("Circle", "@"),
  ]);
  // A method changes with those that replace it, a field without the parameter.
  const methods = await changes({
    ...all,
    "main.cpp": main.replace("|", "").replace("s.area", "s.ar|ea"),
  });
  assert.equal(methods.join("").match(/@/g)?.length, 4);
  const [, field] = await changes({
    ...all,
    "main.cpp": main.replace("|", ""),
    "shape.hpp": header.replace("double r;", "double |r;"),
  });
  assert.equal(
    field,
    source.replace(": r(r)", ": @(r)").replace("r * r", "@ * @"),
  );
});

test("overloads, scopes and lambdas keep their names apart", async () => {
  assert.equal(
    await one(
      "int f(int n) { return n; } double f(double n) { return n; } int main() { return |f(1) + f(2.0); }",
    ),
    "int @(int n) { return n; } double f(double n) { return n; } int main() { return @(1) + f(2.0); }",
  );
  assert.equal(
    await one(
      "int k = 1; int main() { auto g = [|k = 2](int n) { return n + k; }; return g(k); }",
    ),
    "int k = 1; int main() { auto g = [@ = 2](int n) { return n + @; }; return g(k); }",
  );
  assert.equal(
    await one(
      "struct A { int |x, y; }; int main() { A a{.x = 1}; auto [x, y] = a; int A::*p = &A::x; return a.x + x + a.*p; }",
    ),
    "struct A { int @, y; }; int main() { A a{.@ = 1}; auto [x, y] = a; int A::*p = &A::@; return a.@ + x + a.*p; }",
  );
  assert.equal(
    await one(
      "namespace a { struct |N { N *next; }; } struct N { a::N inner; }; int main() { N n; a::N m; }",
    ),
    "namespace a { struct @ { @ *next; }; } struct N { a::@ inner; }; int main() { N n; a::@ m; }",
  );
});

test("names beside what Clang adds by itself", async () => {
  assert.equal(
    await one(
      "#include <string>\n#include <vector>\nint main() { std::vector<std::string> |b(2); return b[0].size() + b.size(); }",
    ),
    "#include <string>\n#include <vector>\nint main() { std::vector<std::string> @(2); return @[0].size() + @.size(); }",
  );
  // The calls that a coroutine makes have the position of its name.
  const task =
    "#include <coroutine>\nstruct Task { struct promise_type { Task get_return_object() { return {}; } std::suspend_never initial_suspend() { return {}; } std::suspend_never final_suspend() noexcept { return {}; } void return_void() {} void unhandled_exception() {} }; };\nTask |wait() { co_await std::suspend_never{}; }\nint main() { wait(); }";
  assert.equal(
    await one(task),
    task.replace("|wait", "@").replace("wait()", "@()"),
  );
  await assert.rejects(
    rename(
      { "m.cpp": task.replace("|", "").replace("return_void", "|return_void") },
      "done",
    ),
    /duplicate declaration or change/,
  );
});

test("templates change with their members, copies and special versions", async () => {
  assert.equal(
    await one(
      "template <class T> struct |Box { T item; Box(T t) : item(t) {} T get(); }; template <class T> T Box<T>::get() { return item; } template <> struct Box<bool> { Box(int); }; template <class T> Box(T *) -> Box<int>; int main() { Box b(1); Box<int> c(2); return b.get(); }",
    ),
    "template <class T> struct @ { T item; @(T t) : item(t) {} T get(); }; template <class T> T @<T>::get() { return item; } template <> struct @<bool> { @(int); }; template <class T> @(T *) -> @<int>; int main() { @ b(1); @<int> c(2); return b.get(); }",
  );
  assert.equal(
    await one(
      "template <class T> struct Box { T get(); T item; }; template <class |T> T Box<T>::get() { T copy = item; return copy; }",
    ),
    "template <class T> struct Box { T get(); T item; }; template <class @> @ Box<@>::get() { @ copy = item; return copy; }",
  );
});

test("a header that C and C++ share, and a macro", async () => {
  const [header, c, cpp] = await changes({
    "api.h":
      '#ifdef __cplusplus\nextern "C" {\n#endif\nint |size(int n);\n#ifdef __cplusplus\n}\n#endif\n',
    "api.c": '#include "api.h"\nint size(int n) { return n; }\n',
    "main.cpp":
      '#include "api.h"\n#define TWICE(x) (size(x) * 2)\nint main() { return TWICE(size(1)); }\n',
  });
  assert.match(header, /int @\(int n\);/);
  assert.equal(c, '#include "api.h"\nint @(int n) { return n; }\n');
  assert.match(cpp, /\(@\(x\) \* 2\)\nint main\(\) \{ return TWICE\(@\(1\)\)/);
  assert.equal(
    await one("#define |LIMIT 4\nint main() { return LIMIT; }"),
    "#define @ 4\nint main() { return @; }",
  );
});

test("a notebook changes across its cells, also beside other letters", async () => {
  const doc: Doc = {
    ...newDoc("n.cpp", ""),
    name: "n.cppcnb",
    cells: [
      cell("declarations", "struct Lamp { int power; };"),
      cell(
        "code",
        'Lamp lamp{3};\nconst char *é = "日本"; int n = lamp.power;',
      ),
      cell("code", "lamp.power = n;"),
    ],
  };
  const [first, second, third] = doc.cells!;
  const plan = await prepareClangRename(
    doc,
    second.id,
    second.source.indexOf("power") + 1,
    [doc],
    understand,
  );
  assert.deepEqual(
    plan.target.occurrences.map((o) => o.id),
    [first.id, second.id, third.id],
  );
  const [changed] = await plan.apply("watts");
  assert.deepEqual(
    changed.cells!.map((c) => c.source),
    doc.cells!.map((c) => c.source.replace("power", "watts")),
  );
});

test("a mistake elsewhere in a notebook is named with its cell", async () => {
  const doc: Doc = {
    ...newDoc("n.cpp", ""),
    name: "n.cppcnb",
    cells: [cell("code", "int size = 1;"), cell("code", "size++;\nsize--")],
  };
  await assert.rejects(
    prepareClangRename(doc, doc.cells![0].id, 5, [doc], understand),
    /n\.cppcnb, cell 2, line 2 first: expected ';'/,
  );
});

test("unsafe renames are refused with a reason", async () => {
  const cases: [string, string, RegExp][] = [
    ["int a; int main() { int |b = a; return a; }", "a", /which symbol/],
    [
      "int main() { int |a = 1; int b = a; return b; }",
      "b",
      /no longer compile/,
    ],
    [
      "int |f() { return 1; } int main() { return f() }",
      "g",
      /m\.cpp, line 1 first: expected ';'/,
    ],
    [
      "struct A { int |x; }; struct B { int x; }; template <class T> int f(T t) { return t.x; } int main() { return f(A{}) + f(B{}); }",
      "y",
      /several things/,
    ],
    [
      "struct A { int |x; }; struct B { int x; }; template <class T> int f(T t) { return t.x; }",
      "y",
      /which structure/,
    ],
    ["int |a = 1;", "class", /valid, non-reserved/],
    ["int |a = 1;", "a", /different name/],
    ["int main() { return __builtin_abs|(1); }", "a", /library/],
  ];
  for (const [source, next, reason] of cases)
    await assert.rejects(rename({ "m.cpp": source }, next), reason, source);
  // A second file can already have a function of that name.
  await assert.rejects(
    rename(
      { "a.cpp": "int |f() { return 1; }", "b.cpp": "int g() { return 2; }" },
      "g",
    ),
    /duplicate/,
  );
});

test("definitions: the class, the body and the version that is called", async () => {
  const line = async (sources: Record<string, string>) => {
    const { files, doc, at } = open(sources);
    const target = await clangSymbolAt(doc, doc.id, at, files, understand);
    const place = definitionOf(target, doc, files);
    return place && `${place.doc.name}:${place.line}`;
  };
  const header =
    "struct A {\n  A(int);\n  virtual int run();\n};\nstruct B : A {\n  using A::A;\n  int run() override;\n};\n";
  const source =
    '#include "a.hpp"\nA::A(int) {}\nint A::run() { return 1; }\nint B::run() { return 2; }\n';
  const main = (text: string) => ({
    "a.hpp": header,
    "a.cpp": source,
    "main.cpp":
      `#include "a.hpp"\nint main() { A a(1); B b(2); return a.run() + b.run(); }`.replace(
        text.replace("|", ""),
        text,
      ),
  });
  assert.equal(await line(main("|A a(")), "a.hpp:1");
  assert.equal(await line(main("a.r|un")), "a.cpp:3");
  assert.equal(await line(main("b.r|un")), "a.cpp:4");
  assert.equal(await line(main("B |b")), "main.cpp:2");
});
