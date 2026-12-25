import { test } from "node:test";
import assert from "node:assert/strict";
import { cppOptions } from "../src/editor/completion.ts";
import { readableCpp } from "../src/editor/cppSyntax.ts";
import { cppWords, loadCppNames } from "../src/editor/cppWords.ts";
import { headerNames } from "../src/editor/headerNames.ts";
import { outlineFunctions } from "../src/editor/outline.ts";
import { newDoc, type CppStandard } from "../src/model.ts";

test("the outline names functions with their class and namespace", () => {
  const source = `#include <array>
namespace shapes {
class Circle {
 public:
  explicit Circle(double r) : radius(r) {}
  ~Circle() = default;
  double area() const { return 3 * radius * radius; }
  bool operator==(const Circle &other) const { return radius == other.radius; }
  void scale(double by);
 private:
  double radius;
};
}
void shapes::Circle::scale(double by) { radius *= by; }
template <typename T> T biggest(T a, T b) { return a > b ? a : b; }
int main() {
  std::array<int, 3> list{1, 2, 3};
  auto twice = []<class T>(T x) { return x * 2; };
  if consteval { return 1; }
}
int after() { return 1; }
`;
  assert.deepEqual(
    outlineFunctions(source, true).map(({ name, line }) => [name, line]),
    [
      ["shapes::Circle::Circle", 5],
      ["shapes::Circle::~Circle", 6],
      ["shapes::Circle::area", 7],
      ["shapes::Circle::operator==", 8],
      ["shapes::Circle::scale", 14],
      ["biggest", 15],
      ["main", 16],
      ["after", 21],
    ],
  );
});

test("code is made readable without moving anything", () => {
  const source = `std::array<int, 3> a{1, 2}; std::array<int, 3> b{};
auto f = []<class T>(T x) { return x; };
if (not a or b and c) return;
auto s = "array<int, 3> x{ or";
// not a word`;
  const readable = readableCpp(source);
  assert.equal(readable.length, source.length);
  assert.deepEqual(readable.split("\n"), [
    "std::array<int, 3> a(1, 2); std::array<int, 3> b=0;",
    "auto f = []         (T x) { return x; };",
    "if (!   a || b &&  c) return;",
    'auto s = "array<int, 3> x{ or";',
    "// not a word",
  ]);
  assert.equal(
    readableCpp("vector<int> v{1}; vector<vector<T>> w{};"),
    "vector<int> v(1); vector<vector<T>> w=0;",
  );
  const method = "auto all() -> vector<int> override {}";
  assert.equal(readableCpp(method), method);
  // The body of a class or function is not a list.
  const body = "template <> struct A<3> B { int x; };";
  assert.equal(readableCpp(body), body);
});

function words(source: string, standard: CppStandard = "c++23", scope = "") {
  const file = newDoc("main.cpp", source);
  const found = cppWords(standard, file, [], file.id, source, -1, scope);
  return new Map(found.map((word) => [word.label, word]));
}

test("names of the library bring their header and follow the standard", async () => {
  await loadCppNames();
  const plain = words("");
  assert.equal(plain.get("std::vector")?.include, "#include <vector>");
  assert.equal(plain.get("std::cout")?.include, "#include <iostream>");
  assert.equal(plain.get("std::println")?.include, "#include <print>");
  assert.equal(plain.get("std::sort")?.include, "#include <algorithm>");
  assert.equal(plain.get("std::move")?.include, "#include <utility>");
  assert.ok(!plain.has("vector"));
  assert.ok(!words("", "c++98").has("std::unordered_map"));
  assert.ok(!words("", "c++20").has("std::println"));
  assert.ok(words("", "c++20").has("std::format"));

  const whole = words("#include <vector>\nusing namespace std;\n");
  assert.ok(whole.has("vector") && !whole.get("vector")!.include);
  assert.equal(whole.get("sort")?.include, "#include <algorithm>");

  const inside = words("", "c++20", "std::");
  assert.equal(inside.get("vector")?.include, "#include <vector>");
  assert.equal(inside.get("ranges")?.type, "namespace");
  assert.equal(
    words("", "c++20", "std::ranges::").get("sort")?.include,
    "#include <algorithm>",
  );
  assert.equal(words("", "c++20", "geometry::").size, 0);
});

test("keywords follow the standard, and names of the project are offered", () => {
  assert.ok(!words("", "c++98").has("nullptr"));
  assert.ok(words("", "c++11").has("nullptr"));
  assert.ok(!words("", "c++17").has("concept"));
  assert.ok(words("", "c++20").has("concept"));
  const own = words("class Circle { int radius; };\n#define LIMIT 3\n");
  for (const name of ["Circle", "radius", "LIMIT"]) assert.ok(own.has(name));
});

test("Clang's suggestions leave out what nobody writes", () => {
  const rows = `COMPLETION: size : [#size_type#]size()[# const#]
COMPLETION: push_back : [#void#]push_back(<#const int &x#>)
COMPLETION: push_back : [#void#]push_back(<#int &&x#>)
COMPLETION: hidden (Inaccessible) : [#int#]hidden
COMPLETION: vector : vector::
COMPLETION: ~vector : [#void#]~vector()
COMPLETION: operator= : [#vector &#]operator=(<#const vector &x#>)
COMPLETION: _M_start : [#int *#]_M_start
COMPLETION: length : [#int#]length`;
  const members = cppOptions(rows, "member");
  assert.deepEqual(
    members.map(({ label, type }) => [label, type]),
    [
      ["size", "method"],
      ["push_back", "method"],
      ["length", "property"],
    ],
  );
  assert.equal(
    members[1].info,
    "void push_back(const int &x)\nvoid push_back(int &&x)",
  );
  assert.ok(cppOptions(rows, "scope").some(({ label }) => label === "vector"));
});

test("C++ files are offered the headers of C++", () => {
  const file = newDoc("main.cpp");
  const names = (year: number) =>
    headerNames(file, [file], false, year, [], true).map(({ name }) => name);
  assert.ok(names(2023).includes("print") && names(2023).includes("cstdio"));
  assert.ok(!names(2020).includes("print"));
  assert.ok(names(2023).includes("generator"));
  assert.ok(!names(2020).includes("generator"));
  assert.ok(
    !headerNames(file, [file], false, 2017).some((h) => h.name === "vector"),
  );
});
