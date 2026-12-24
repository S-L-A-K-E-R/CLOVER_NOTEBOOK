import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, catalogOf, includeLine, included } from "../src/catalog.ts";
import { cell, newDoc } from "../src/model.ts";
test("catalog contains unique ISO headers through C23 and flags unavailable targets", () => {
  const iso = catalog.filter((e) => e.edition);
  assert.equal(iso.length, 31);
  assert.equal(new Set(catalog.map((e) => e.header)).size, catalog.length);
  assert.deepEqual(
    iso.filter((e) => e.blocked).map((e) => e.header),
    ["setjmp.h", "signal.h", "stdbit.h", "stdckdint.h", "threads.h"],
  );
  assert.deepEqual(
    catalogOf("c", true)
      .filter((e) => e.blocked)
      .map((e) => e.header),
    ["threads.h"],
  );
  assert.equal(includeLine("SDL3/SDL.h"), "#include <SDL3/SDL.h>");
  assert.equal(includeLine("stdbool.h"), "#include <stdbool.h>");
  assert.equal(includeLine("plot.h"), '#include "plot.h"');
});
test("header detection accepts spacing and ignores comments, strings and Markdown", () => {
  const doc = newDoc("app.ccnb");
  doc.cells = [
    cell("markdown", "#include <stdio.h>"),
    cell(
      "code",
      '//#include "a.h"\n/* #include <stdlib.h> */\nputs("#include <math.h>");\n# include  <stdbool.h>\n',
    ),
    cell("declarations", '#include "plot.h"'),
  ];
  assert.deepEqual([...included(doc)], ["stdbool.h", "plot.h"]);
});
