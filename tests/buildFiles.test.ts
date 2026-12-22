import assert from "node:assert/strict";
import test from "node:test";
import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { buildFile } from "../src/editor/buildFiles.ts";

const styles = tagHighlighter([
  { tag: t.keyword, class: "keyword" },
  { tag: t.comment, class: "comment" },
  { tag: t.string, class: "string" },
  { tag: t.function(t.variableName), class: "function" },
  { tag: t.macroName, class: "variable" },
  { tag: t.typeName, class: "option" },
  { tag: [t.number, t.bool], class: "constant" },
  { tag: t.escape, class: "escape" },
]);

// The colored parts of a text, each as "style:text". Neighbors with the same
// style are joined, and punctuation is left out.
function colors(path: string, text: string) {
  const parts: { style: string; from: number; to: number }[] = [];
  const tree = buildFile(path)!.language.parser.parse(text);
  highlightTree(tree, styles, (from, to, style) => {
    const last = parts.at(-1);
    if (last?.style === style && last.to === from) last.to = to;
    else parts.push({ style, from, to });
  });
  return parts.map((p) => p.style + ":" + text.slice(p.from, p.to));
}
const make = (text: string) => colors("Makefile", text);
const cmake = (text: string) => colors("CMakeLists.txt", text);

test("build files are recognized by name in any folder", () => {
  for (const name of [
    "Makefile",
    "makefile",
    "GNUmakefile",
    "src/Makefile",
    "Makefile.am",
    "Makefile.linux",
    "rules.mk",
  ])
    assert.equal(buildFile(name)?.label, "Makefile", name);
  for (const name of [
    "CMakeLists.txt",
    "lib/CMakeLists.txt",
    "cmake/FindFoo.cmake",
    "config.cmake.in",
  ])
    assert.equal(buildFile(name)?.label, "CMake", name);
  for (const name of [
    "main.c",
    "Makefile.c",
    "Makefile.md",
    "Makefile/notes.txt",
    "notes.txt",
    "makefiles",
    "cmake",
  ])
    assert.equal(buildFile(name), undefined, name);
});

test("a Makefile's variables, rules and recipes", () => {
  assert.deepEqual(make("CC := gcc # compiler\nCFLAGS += -DX='1 2'\n"), [
    "variable:CC",
    "comment:# compiler",
    "variable:CFLAGS",
    "string:'1 2'",
  ]);
  assert.deepEqual(
    make('.PHONY: all\nall: main.o | dir\n\t@echo "hi $(CC)" $@ $$HOME # x\n'),
    [
      "keyword:.PHONY",
      "function:all",
      'string:"hi ',
      "variable:$(CC)",
      'string:"',
      "variable:$@",
      "escape:$$",
      "comment:# x",
    ],
  );
  assert.deepEqual(make("debug: CFLAGS += -g\nall: ; echo 'a'\n"), [
    "function:debug",
    "variable:CFLAGS",
    "function:all",
    "string:'a'",
  ]);
});

test("Makefile functions and nested references", () => {
  assert.deepEqual(make("O = $(patsubst %.c,$(DIR)/%.o,$(SRC:.c=.o)) end"), [
    "variable:O",
    "variable:$(",
    "function:patsubst",
    "variable:$(DIR)",
    "variable:$(SRC",
    // The end of SRC and the end of patsubst.
    "variable:))",
  ]);
  assert.deepEqual(make("$(eval $(call rule,a (b) c))\nX = 1"), [
    "variable:$(",
    "function:eval",
    "variable:$(",
    "function:call",
    "function:rule",
    "variable:))",
    "variable:X",
  ]);
});

test("Makefile directives, unless the word is a name", () => {
  assert.deepEqual(
    make('ifeq ($(OS),"NT")\nelse ifdef A\nendif\n-include a.d\n'),
    [
      "keyword:ifeq",
      "variable:$(OS)",
      'string:"NT"',
      "keyword:else",
      "keyword:ifdef",
      "variable:A",
      "keyword:endif",
      "keyword:-include",
    ],
  );
  assert.deepEqual(make("export PATH := x\ninclude = 1\nexport: a\n"), [
    "keyword:export",
    "variable:PATH",
    "variable:include",
    "function:export",
  ]);
  assert.deepEqual(make("define run =\n\t@echo '$(1)'\nendef\nX = 1\n"), [
    "keyword:define",
    "variable:run",
    "string:'",
    "variable:$(1)",
    "string:'",
    "keyword:endef",
    "variable:X",
  ]);
});

test("a tab starts a recipe only after a rule", () => {
  assert.deepEqual(make("ifdef A\n\tB = 1\nendif\n"), [
    "keyword:ifdef",
    "variable:A",
    "variable:B",
    "keyword:endif",
  ]);
  // Blank lines, comments and conditions do not end the recipe.
  assert.deepEqual(make("a:\n\n# c\nifdef A\n\tB = 1\nendif\n\tC = 1\n"), [
    "function:a",
    "comment:# c",
    "keyword:ifdef",
    "variable:A",
    "keyword:endif",
  ]);
});

test("Makefile lines that continue", () => {
  assert.deepEqual(make("S = a \\\n  b: \\\n  c\n# one \\\ntwo\nT = 1\n"), [
    "variable:S",
    "comment:# one \\",
    "comment:two",
    "variable:T",
  ]);
  assert.deepEqual(make("a \\\nb: c\n\tawk '{ \\\n\t x }' f\n"), [
    "function:a",
    "function:b",
    "string:'{ \\",
    "string:x }'",
  ]);
});

test("an apostrophe or an open bracket does not color what follows", () => {
  assert.deepEqual(make("X = don't $(Y\nZ = 1\n"), [
    "variable:X",
    "variable:$(Y",
    "variable:Z",
  ]);
  assert.deepEqual(make("$(error Can't find 'a')\nZ = 1\n"), [
    "variable:$(",
    "function:error",
    "string:'a'",
    "variable:)",
    "variable:Z",
  ]);
});

test("CMake commands, options, variables and constants", () => {
  assert.deepEqual(
    cmake(
      "cmake_minimum_required(VERSION 3.20)\nproject(APP C)\nset(name ON)\n",
    ),
    [
      "function:cmake_minimum_required",
      "option:VERSION",
      "constant:3.20",
      "function:project",
      "function:set",
      "variable:name",
      "constant:ON",
    ],
  );
  assert.deepEqual(
    cmake("IF (NOT WIN32 AND x MATCHES 1)\n  list(APPEND SRC a.c)\nendif()"),
    [
      "keyword:IF",
      "keyword:NOT",
      "variable:WIN32",
      "keyword:AND",
      "keyword:MATCHES",
      "constant:1",
      "function:list",
      "option:APPEND",
      "variable:SRC",
      "keyword:endif",
    ],
  );
});

test("CMake strings, references and generator expressions", () => {
  assert.deepEqual(cmake('message(STATUS "a ${B_${C}} \\" $ENV{D}\nb" E)'), [
    "function:message",
    "option:STATUS",
    'string:"a ',
    "variable:${B_${C}}",
    'escape:\\"',
    "variable:$ENV{D}",
    'string:b"',
  ]);
  assert.deepEqual(cmake("f(PUBLIC $<$<CONFIG:Debug>:-g>)\ng()"), [
    "function:f",
    "option:PUBLIC",
    "function:$<$<CONFIG",
    "function:>",
    "function:>",
    "function:g",
  ]);
});

test("CMake comments and bracket arguments", () => {
  assert.deepEqual(cmake("#[[ a\nset(b) ]] f()\n# c ]]\ng([=[ ]] ]=])"), [
    "comment:#[[ a",
    "comment:set(b) ]]",
    "function:f",
    "comment:# c ]]",
    "function:g",
    "string:[=[ ]] ]=]",
  ]);
});
