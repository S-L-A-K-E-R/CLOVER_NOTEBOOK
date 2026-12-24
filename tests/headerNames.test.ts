import assert from "node:assert/strict";
import test from "node:test";
import { headerNames } from "../src/editor/headerNames.ts";
import { newDoc } from "../src/model.ts";
import { relativePath } from "../src/paths.ts";

test("paths are written from the including file", () => {
  assert.equal(relativePath("", "list.h"), "list.h");
  assert.equal(relativePath("src", "src/list.h"), "list.h");
  assert.equal(relativePath("src", "include/list.h"), "../include/list.h");
  assert.equal(relativePath("src/app", "src/list.h"), "../list.h");
  assert.equal(relativePath("src", "srcs/list.h"), "../srcs/list.h");
});

test("quotes offer the workspace and libraries, angle brackets the C library", () => {
  const file = newDoc("src/list.h");
  const files = [file, newDoc("include/a.h"), newDoc("src/b.h"), newDoc("c.c")];
  const names = (quoted: boolean, year = 2018) =>
    headerNames(file, files, quoted, year).map(({ name }) => name);
  assert.deepEqual(names(true).slice(0, 2), ["../include/a.h", "b.h"]);
  assert.ok(names(true).includes("plot.h"));
  assert.ok(!names(true).includes("stdio.h"));
  assert.ok(!names(true).includes("list.h"));
  assert.ok(names(false).includes("stdio.h"));
  assert.ok(!names(false).includes("b.h"));
  // Headers that cannot work in the browser or in this version of C.
  assert.ok(!names(false).includes("threads.h"));
  assert.ok(!names(false).includes("stdbit.h"));
  const inC23 = names(false, 2023);
  assert.ok(inC23.includes("stdbit.h") && inC23.includes("setjmp.h"));
  assert.ok(!inC23.includes("threads.h"));
});
