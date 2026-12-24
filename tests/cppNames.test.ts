import { test } from "node:test";
import assert from "node:assert/strict";
import { parameterCount, plainName, readableName } from "../src/cppNames.ts";

test("names are found in what the C++ linker and browsers show", () => {
  for (const [symbol, name, parameters] of [
    ["main", "main", undefined],
    ["geo::counter", "geo::counter", undefined],
    ["geo::Shape::area() const", "geo::Shape::area", 0],
    ["plain(int, double)", "plain", 2],
    ["int geo::big<int>(int, int)", "geo::big", 2],
    [
      "std::__2::vector<int, std::__2::allocator<int>> geo::read<int>(char const*)",
      "geo::read",
      1,
    ],
    ["geo::operator+(geo::V, geo::V)", "geo::operator+", 2],
    ["geo::Shape::~Shape()", "geo::Shape::~Shape", 0],
    ["vtable for geo::Shape", "geo::Shape", undefined],
    ["typeinfo name for Shape", "Shape", undefined],
    [
      "operator<<(std::__2::basic_ostream<char, std::__2::char_traits<char>>&, A const&)",
      "operator<<",
      2,
    ],
    ["bool operator< <int>(A<int> const&, A<int> const&)", "operator<", 2],
    ["Grid::operator()(int, int)", "Grid::operator()", 2],
    ["A::operator bool() const", "A::operator bool", 0],
    [
      "apply(std::__2::function<int (int, int)>, int (*)(int, int))",
      "apply",
      2,
    ],
    ["(anonymous namespace)::help(int)", "(anonymous namespace)::help", 1],
  ] as const) {
    assert.equal(plainName(symbol), name, symbol);
    assert.equal(parameterCount(symbol), parameters, symbol);
  }
});

test("long names of the library become the ones that people write", () => {
  assert.equal(
    readableName(
      "split(std::__2::basic_string<char, std::__2::char_traits<char>, std::__2::allocator<char>> const&, std::__2::vector<int, std::__2::allocator<int>>&)",
    ),
    "split(std::string const&, std::vector<int>&)",
  );
});
