import test from "node:test";
import assert from "node:assert/strict";
import { cppLanguage } from "@codemirror/lang-cpp";
import { signatures, labelsAt } from "../src/editor/signatures.ts";
import { newDoc, cell } from "../src/model.ts";
test("hint only the innermost call, including complex arguments and unnamed parameters", () => {
  const doc = newDoc("x.ccnb");
  doc.cells = [
    cell("declarations", "int blend(double, const char *label, int counts[]);"),
  ];
  const src = 'blend(pow(1,2), /*note*/ "a,b", a);';
  const names = signatures(doc, []);
  const at = (i: number) =>
    labelsAt(
      cppLanguage.parser.parse(src),
      (a, b) => src.slice(a, b),
      i,
      names,
    ).map((x) => [x.label, src[x.at]]);
  assert.deepEqual(at(10), [
    ["base", "1"],
    ["exponent", "2"],
  ]);
  assert.deepEqual(at(29), [
    ["label", '"'],
    ["counts", "a"],
  ]);
  assert.deepEqual(at(2), []);
  assert.deepEqual(at(src.length - 1), []);
});
