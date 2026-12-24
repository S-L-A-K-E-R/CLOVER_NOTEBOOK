import { test } from "node:test";
import assert from "node:assert/strict";
import { standardWords } from "../src/editor/standardWords.ts";
import { newDoc, type Standard } from "../src/model.ts";
const file = newDoc("main.c", "");
function words(standard: Standard, source = "") {
  return new Map(
    standardWords(standard, file, [], file.id, source).map((w) => [w.label, w]),
  );
}
test("gate later keywords and macros in ISO and GNU modes, with the words of C23 only there", () => {
  for (const mode of [
    "c90",
    "gnu90",
    "c99",
    "gnu99",
    "c11",
    "gnu11",
    "c17",
    "gnu17",
    "c23",
    "gnu23",
  ] as const) {
    const w = words(mode, '// nullptr\nint *p=nullptr; char *s="constexpr";');
    assert.equal(w.has("nullptr"), mode.endsWith("23"));
    assert.equal(w.has("constexpr"), mode.endsWith("23"));
    assert.equal(w.has("restrict"), !mode.endsWith("90"));
    assert.equal(w.has("snprintf"), !mode.endsWith("90"));
    assert.equal(w.has("bool"), !mode.endsWith("90"));
    assert.equal(w.has("alignas"), !/9[09]$/.test(mode));
  }
  assert.equal(words("c17").get("true")?.include, "#include <stdbool.h>");
  assert.equal(
    words("c17", "#include <stdbool.h>").get("true")?.include,
    undefined,
  );
  assert.equal(words("c11").get("alignof")?.include, "#include <stdalign.h>");
  assert.equal(words("c17", "int nullptr=3;").get("nullptr")?.type, "variable");
  const header = newDoc("defs.h", "#define nullptr 0\n");
  const local = standardWords(
    "c17",
    file,
    [header],
    file.id,
    '#include "defs.h"',
  );
  assert.ok(local.some((w) => w.label === "nullptr"));
});

test("fallback keeps typedefs, enum constants and function pointers, never their operands", () => {
  for (const source of [
    "typedef int nullptr;",
    "typedef int (*nullptr)(int);",
    "enum Numbers { nullptr = 7 };",
    "int (*nullptr)(int);",
    "void example(int *nullptr);",
  ])
    assert.equal(words("c17", source).get("nullptr")?.type, "variable", source);
  for (const source of [
    "enum Numbers { item = nullptr };",
    "typedef nullptr Alias;",
    "int *p = nullptr;",
    "int items[nullptr];",
  ])
    assert.ok(!words("c17", source).has("nullptr"), source);
});
