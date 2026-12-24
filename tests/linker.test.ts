import assert from "node:assert/strict";
import { test } from "node:test";
import { explainLinks } from "../src/editor/linker.ts";
import { diagnostics } from "../src/notebook.ts";
import { newDoc } from "../src/model.ts";
test("wasm aliases collapse and suggestions skip prototypes, private functions and text", () => {
  const a = newDoc("starter.c"),
    b = newDoc("solve.c", "int sum(int,int); int main(void){return sum(3,4);}"),
    sum = newDoc("sum.c", "int sum(int a,int b){return a+b;}"),
    other = newDoc(
      "other.c",
      "/* int sum(void){} */ static int sum(int n){return n;}",
    ),
    decl = newDoc("proto.c", "int sum(int,int);");
  const raw =
    ["__main_void", "main", "__original_main"]
      .map((name) => "wasm-ld: error: duplicate symbol: " + name)
      .join("\n") +
    "\nwasm-ld: error: build/0001.o: undefined symbol: sum\nwasm-ld: error: unrelated";
  const { problems, report } = explainLinks(
    diagnostics(raw).problems,
    raw,
    [a, b],
    [a, b, sum, other, decl],
  );
  assert.equal(problems.length, 3);
  assert.match(problems[0].hint!, /starter.c, solve.c/);
  assert.equal(
    problems[1].hint,
    "Possible definition in sum.c. Include the matching source file.",
  );
  assert.equal(problems[2].message, "wasm-ld: error: unrelated");
  assert.deepEqual(report?.suggested, [sum.id]);
  assert.equal(report?.raw, raw);
});

test("files are only added when every missing definition has one clear source", () => {
  const main = newDoc("main.c", "int main(void){return sum(1,2)+count;}");
  const sum = newDoc("sum.c", "int sum(int a,int b){return a+b;}");
  const count = newDoc(
    "count.c",
    "extern int other;\nint count = 3, *place;\nint total(void);\nstatic int hidden;",
  );
  const program = newDoc(
    "program.c",
    "int sum(int a,int b){return 0;} int main(void){return 0;}",
  );
  const files = [main, sum, count, program];
  const undefinedSymbols = (...names: string[]) =>
    names.map((name) => `wasm-ld: error: 0001.o: undefined symbol: ${name}`);
  const needed = (lines: string[], among = files) => {
    const raw = lines.join("\n");
    return explainLinks(
      diagnostics(raw).problems,
      raw,
      [main],
      among,
    ).needed.map(({ id }) => among.find((f) => f.id === id)!.name);
  };
  // The copy in program.c belongs to another program.
  assert.deepEqual(needed(undefinedSymbols("sum", "count")), [
    "sum.c",
    "count.c",
  ]);
  assert.deepEqual(needed(undefinedSymbols("place")), ["count.c"]);
  assert.deepEqual(needed(undefinedSymbols("other", "total", "hidden")), []);
  const copy = newDoc("copy.c", sum.source);
  assert.deepEqual(needed(undefinedSymbols("sum"), [...files, copy]), []);
  assert.deepEqual(
    needed([
      ...undefinedSymbols("sum"),
      "main.c:1:1: error: expected expression",
    ]),
    [],
  );
  assert.deepEqual(
    needed([
      ...undefinedSymbols("sum"),
      "wasm-ld: error: duplicate symbol: count",
    ]),
    [],
  );
});

test("C++ files are found by the names the linker shows", () => {
  const main = newDoc("main.cpp", "int main() {}");
  const shapes = newDoc(
    "shapes.cpp",
    `#include "shapes.h"
namespace geo {
int counter = 0;
const int hidden = 3;
Shape::~Shape() = default;
double Shape::area() const { return 0; }
template <> int big<int>(int a, int b) { return a > b ? a : b; }
V operator+(V a, V b) { return a; }
}
int geo::Shape::made = 0;`,
  );
  const names = newDoc(
    "names.cc",
    "using namespace geo;\nstd::string Shape::name(const std::vector<int> &ids) const { return {}; }\nstatic void help() {}\nnamespace { void inside() {} }",
  );
  const two = newDoc("two.cpp", "int plain(int a) { return a; }");
  const three = newDoc("three.cpp", "int plain(int a, double b) { return a; }");
  const shared = newDoc(
    "shared.cpp",
    'extern "C" int cfun(int x) { return x; }',
  );
  const c = newDoc("old.c", "int old(int x) { return x; }");
  const files = [main, shapes, names, two, three, shared, c];
  const look = (...symbols: string[]) => {
    const raw = symbols
      .map((name) => `wasm-ld: error: main.o: undefined symbol: ${name}`)
      .join("\n");
    return explainLinks(diagnostics(raw).problems, raw, [main], files);
  };
  for (const [symbol, file] of [
    ["geo::counter", shapes],
    ["geo::Shape::made", shapes],
    ["geo::Shape::area() const", shapes],
    ["int geo::big<int>(int, int)", shapes],
    ["geo::operator+(geo::V, geo::V)", shapes],
    [
      "geo::Shape::name(std::__2::vector<int, std::__2::allocator<int>> const&) const",
      names,
    ],
    ["plain(int)", two],
    ["plain(int, double)", three],
    ["cfun", shared],
  ] as const)
    assert.deepEqual(
      look(symbol).needed.map(({ id }) => id),
      [file.id],
      symbol,
    );
  assert.deepEqual(
    look("vtable for geo::Shape").needed.map(({ id }) => id),
    [shapes.id, names.id],
  );
  for (const symbol of ["geo::hidden", "help()", "inside()", "geo::nothing()"])
    assert.deepEqual(look(symbol).needed, [], symbol);
  const { needed, problems } = look("old(int)");
  assert.deepEqual(needed, []);
  assert.match(problems[0].hint!, /old\.c defines it in C\. Write extern "C"/);
  assert.match(look("plain").problems[0].hint!, /defines it in C\+\+/);
  assert.equal(
    look(
      "geo::Shape::name(std::__2::vector<int, std::__2::allocator<int>> const&) const",
    ).problems[0].message,
    "No definition of geo::Shape::name(std::vector<int> const&) const was linked.",
  );
});
