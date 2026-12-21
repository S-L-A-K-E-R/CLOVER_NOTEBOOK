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
