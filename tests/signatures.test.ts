import test from "node:test";
import assert from "node:assert/strict";
import { cppLanguage } from "@codemirror/lang-cpp";
import {
  callAt,
  loadLibraryFunctions,
  signatures,
} from "../src/editor/signatures.ts";
import { newDoc, cell } from "../src/model.ts";

await loadLibraryFunctions();
test("hint only the innermost call, including complex arguments and unnamed parameters", () => {
  const doc = newDoc("x.ccnb");
  doc.cells = [
    cell("declarations", "int blend(double, const char *label, int counts[]);"),
  ];
  const src = 'blend(pow(1,2), /*note*/ "a,b", a);';
  const names = signatures(doc, []);
  const at = (i: number) =>
    callAt(
      cppLanguage.parser.parse(src),
      (a, b) => src.slice(a, b),
      i,
      names,
    )?.labels.map((x) => [x.label, src[x.at]]) ?? [];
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

test("standard, callback, macro and bundled signatures include types before an argument is typed", () => {
  const file = newDoc("app.c", "#include <stdlib.h>");
  const names = signatures(file, []);
  assert.ok(names.size > 600);
  assert.deepEqual(names.get("realloc"), [
    "void *",
    [
      ["void *ptr", "ptr"],
      ["size_t size", "size"],
    ],
  ]);
  assert.equal(
    names.get("qsort")?.[1][3][0],
    "int (*compare)(const void *, const void *)",
  );
  for (const name of [
    "assert",
    "fscanf",
    "sinf",
    "mktime",
    "wcslen",
    "strtol",
    "plot",
    "DrawRectangle",
    "Vector2Normalize",
    "cJSON_Parse",
    "fgetc",
    "calloc",
    "free",
  ])
    assert.ok(names.has(name), name);
  for (const [text, fn, active] of [
    ["realloc(", "realloc", 0],
    ['printf("%d,%s", 1, ', "printf", 1],
    ["qsort(a, f(2, 3), ", "qsort", 2],
  ] as const) {
    const at = callAt(
      cppLanguage.parser.parse(text),
      (a, b) => text.slice(a, b),
      text.length,
      names,
    );
    assert.equal(at?.name, fn);
    assert.equal(at?.active, active);
  }
});

test("use included workspace headers, resolve pointer return types and ignore unrelated prototypes", () => {
  const file = newDoc(
    "app.c",
    '#include "parent.h"\nint main(void) { return 0; }',
  );
  const headers = [
    newDoc("parent.h", '#include "reader.h"\n'),
    newDoc(
      "reader.h",
      '#include "parent.h"\nchar *read_line(FILE *input, size_t limit);\nint process(void (*callback)(int, int), int n);',
    ),
    newDoc("unused.h", "void read_line(int misleading);"),
  ];
  const names = signatures(file, headers);
  assert.deepEqual(names.get("read_line"), [
    "char *",
    [
      ["FILE *input", "input"],
      ["size_t limit", "limit"],
    ],
  ]);
  assert.deepEqual(
    names.get("process")?.[1].map((p) => p[1]),
    ["callback", "n"],
  );
});
