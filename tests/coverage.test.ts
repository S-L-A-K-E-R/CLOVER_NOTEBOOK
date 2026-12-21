import { test } from "node:test";
import assert from "node:assert/strict";
import {
  coverageCounters,
  coverageLines,
  coverSource,
} from "../src/runtime/coverage.ts";
import { planNotebook } from "../src/notebook.ts";
import { cell } from "../src/model.ts";

test("coverage counters stay independent of playback and combine sites on a line", () => {
  const { cover, hits } = coverageCounters(4);
  for (let i = 0; i < 2000; i++) assert.equal(cover(0, 1), 1);
  cover(1, 0);
  cover(1, 1);
  cover(2, 1);
  const rows = coverageLines(
    [0, 1, 2, 2].map((line, i) => ({
      cell: -1,
      line: line + 1,
      branch: i === 1,
    })),
    hits,
  );
  assert.equal(rows[0].hits, 2000);
  assert.deepEqual(rows[1].outcomes, [{ yes: 1, no: 1 }]);
  assert.equal(rows[2].status, "partial");
});
test("coverage ignores notebook scaffolding and keeps original cell numbers", () => {
  const { source } = planNotebook([
    cell("code", "int x=3;"),
    cell("markdown", "test"),
    cell("code", "if(x)\nx++;"),
  ]);
  const { sites } = coverSource(source, "notebook.c", true);
  assert.deepEqual(
    sites.map((s) => [s.cell, s.line]),
    [
      [0, 1],
      [2, 1],
      [2, 2],
    ],
  );
});
test("probe conditions once and skip missing for conditions", () => {
  const { code, sites } = coverSource(
    "int main(){ int i; for(i=0; i++<2; ) if(i) continue; else break; for(;;)break; do i--;while(i>0); }",
    "x.c",
    false,
  );
  assert.equal(sites.filter((s) => s.branch).length, 3);
  assert.equal(code.split("i++").length, 2);
  assert.match(code, /for\(;;\)\{/);
  assert.throws(
    () => coverSource("#if 0\n#endif\nint main(){}", "t.c", false),
    /conditional/,
  );
});
