import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isHeader,
  isSource,
  languageOf,
  workspaceLanguage,
} from "../src/language.ts";
import { newDoc, restoreCppStandard, startOf } from "../src/model.ts";

test("the name of a file decides its language", () => {
  for (const [name, language, source] of [
    ["main.c", "c", true],
    ["main.cpp", "c++", true],
    ["src/main.cc", "c++", true],
    ["main.cxx", "c++", true],
    ["main.C", "c++", true],
    ["list.hpp", "c++", false],
    ["list.hh", "c++", false],
    ["list.tpp", "c++", false],
  ] as const) {
    assert.equal(languageOf(newDoc(name)), language, name);
    assert.equal(isSource(name), source, name);
    assert.equal(isHeader(name), !source, name);
  }
  for (const name of ["main.cpp.txt", "cpp", "notes.md", "a.cs"])
    assert.ok(!isSource(name) && !isHeader(name), name);
  assert.match(startOf("main.cpp"), /#include <iostream>/);
  assert.match(startOf("main.c"), /#include <stdio.h>/);
});

test("a .h file is read as what it contains, or as the files around it", () => {
  const c = newDoc("main.c"),
    cpp = newDoc("main.cpp");
  const header = (source: string) => newDoc("list.h", source);
  for (const source of [
    "namespace geometry { int area(int); }",
    "template <class T> T twice(T x) { return x * 2; }",
    "#include <vector>\nint sum(const int *);",
    "class List {\n public:\n  int size;\n};",
    "std::size_t count();",
  ])
    assert.equal(languageOf(header(source), [c]), "c++", source);
  for (const source of [
    "#include <stdio.h>\nint area(int);",
    "// std::vector is not C\nint area(int);",
    'const char *text = "namespace x {";',
    "struct node { struct node *next; int class; };",
    // It is written for both.
    '#ifdef __cplusplus\nextern "C" {\n#endif\nint area(int);\n',
  ])
    assert.equal(languageOf(header(source), [c]), "c", source);
  // Nothing tells the languages apart here.
  assert.equal(languageOf(header("int area(int);"), [cpp]), "c++");
  assert.equal(languageOf(header("int area(int);"), [c, cpp]), "c");
  assert.equal(workspaceLanguage([cpp]), "c++");
  assert.equal(workspaceLanguage([]), "c");
});

test("settings from before C++ get the default standard", () => {
  assert.equal(restoreCppStandard(undefined), "c++23");
  assert.equal(restoreCppStandard("c++31"), "c++23");
  assert.equal(restoreCppStandard("c++11"), "c++11");
});
