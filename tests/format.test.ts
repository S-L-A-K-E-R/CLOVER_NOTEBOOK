import { test } from "node:test";
import assert from "node:assert/strict";
import { explainFormats } from "../src/editor/format.ts";
import { newDoc } from "../src/model.ts";
test("explain format warnings at the exact call, accounting for UTF-8 bytes and multiline arguments", () => {
  const doc = newDoc(
    "x.c",
    'int main(){ printf("é"); scanf("%d", x); printf(\n"%d", f); custom("%d", x); }',
  );
  const warning = (
    line: number,
    col: number,
    type: string,
    actual: string,
  ) => ({
    file: doc.name,
    line,
    col,
    severity: "warning" as const,
    message:
      "format specifies type '" +
      type +
      "' but the argument has type '" +
      actual +
      "' [-Wformat]",
  });
  const col = Buffer.byteLength(doc.source.split(", x")[0]) + 3;
  const [a, b, c] = explainFormats(
    [
      warning(1, col, "int *", "int"),
      warning(2, 7, "int", "float"),
      warning(2, 24, "int", "float"),
    ],
    doc,
    [doc],
  );
  assert.match(a.hint!, /&value/);
  assert.match(b.hint!, /%f/);
  assert.equal(c.hint, undefined);
});
