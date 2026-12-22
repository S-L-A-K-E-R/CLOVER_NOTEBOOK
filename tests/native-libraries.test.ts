import { test } from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import {
  neededLibraries,
  unpackLibrary,
  type LibraryManifest,
} from "../src/runtime/nativeLibraries.ts";

const manifest: LibraryManifest = Object.fromEntries(
  Object.entries({
    sqlite: ["sqlite3.h"],
    kann: ["kann.h", "kautodiff.h"],
    unity: ["unity.h"],
  }).map(([id, headers]) => [id, { file: id, headers, bytes: 1, hash: "" }]),
);

test("a program downloads only the libraries it includes", () => {
  assert.deepEqual(neededLibraries(manifest, ["int main(void){}"], []), []);
  assert.deepEqual(
    neededLibraries(
      manifest,
      ['  #  include "sqlite3.h"\n', "#include <kautodiff.h>"],
      ["src/main.c"],
    ),
    ["sqlite", "kann"],
  );
  assert.deepEqual(
    neededLibraries(manifest, ['puts("#include <unity.h>");'], []),
    [],
  );
});

test("a workspace that has its own copy of a library keeps using it", () => {
  assert.deepEqual(
    neededLibraries(
      manifest,
      ['#include "sqlite3.h"\n#include "unity.h"'],
      ["vendor/sqlite3.h"],
    ),
    ["unity"],
  );
});

test("a library file holds headers and objects with names of their own", () => {
  const library = unpackLibrary(
    "demo",
    zipSync({ "demo.h": strToU8("int demo;"), "demo.o": strToU8("obj") }),
  );
  assert.deepEqual(library.headers, [{ path: "demo.h", content: "int demo;" }]);
  assert.deepEqual(
    library.objects.map(({ name }) => name),
    ["clover_demo_demo.o"],
  );
});
