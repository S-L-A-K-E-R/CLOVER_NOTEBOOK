import test from "node:test";
import assert from "node:assert/strict";
import { liveCheck } from "../src/editor/liveCheck.ts";
import { cell, newDoc, type Doc } from "../src/model.ts";

const problem = (file: string) => ({
  file,
  line: 1,
  col: 1,
  severity: "error" as const,
  message: "",
});

test("a header is checked in a program that includes it", () => {
  const files = [
    newDoc("Makefile", "CFLAGS = -Iinc"),
    newDoc("other.c", "int main(void) {}"),
    newDoc("main.cpp", '#include "a.h"\n'),
    newDoc("inc/a.h", '#include "deep/b.h"\n'),
    newDoc("inc/deep/b.h", "int b;"),
    newDoc("alone.h", "int c;"),
  ];
  const look = (at: number) => {
    const { root, alone, language } = liveCheck(files[at], files)!;
    return [root.name, language, alone];
  };
  assert.deepEqual(look(4), ["main.cpp", "c++", false]);
  assert.deepEqual(look(5), ["alone.h", "c", true]);
  assert.deepEqual(look(1), ["other.c", "c", false]);
  assert.equal(liveCheck(files[0], files), undefined);
});

test("cells of a notebook are read in the order they ran", () => {
  const notebook: Doc = {
    ...newDoc("a.ccnb"),
    executionMode: "free",
    cells: [
      { ...cell(), source: "use(x);" },
      { ...cell("markdown"), source: "Text" },
      { ...cell(), source: "int x = 1;" },
    ],
  };
  const step = (i: number) => {
    const { id, source, kind } = notebook.cells![i];
    return { id, source: source + " // older", kind };
  };
  const before = liveCheck(notebook, [notebook])!;
  assert.ok(before.code.indexOf("use(x)") < before.code.indexOf("int x"));
  const after = liveCheck(notebook, [notebook], [step(2), step(0), step(2)])!;
  assert.ok(after.code.indexOf("int x") < after.code.indexOf("use(x)"));
  assert.ok(!after.code.includes("older"));
  assert.deepEqual(after.place([problem("cell-1.c"), problem("list.h")]), [
    problem("cell-3.c"),
    problem("list.h"),
  ]);
  const ordered = { ...notebook, executionMode: "top-to-bottom" as const };
  const { code } = liveCheck(ordered, [ordered], [step(2)])!;
  assert.ok(code.indexOf("use(x)") < code.indexOf("int x"));
  assert.equal(
    liveCheck({ ...notebook, cells: [cell()] }, [notebook]),
    undefined,
  );
});
