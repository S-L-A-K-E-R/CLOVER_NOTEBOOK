import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cppLanguage } from "@codemirror/lang-cpp";
import {
  callAt,
  loadLibraryFunctions,
  signatures,
  type Signature,
} from "../src/editor/signatures.ts";
import { newDoc, cell, restoreParameterHelp } from "../src/model.ts";
import { c23Names, isoNames } from "./iso-names.ts";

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

test("every function and macro that C23 added names all its parameters", () => {
  const names = signatures(newDoc("app.c", ""), []);
  const added = [
    ...Object.values(c23Names).flat(),
    ...isoNames["stdbit.h"],
    ...isoNames["stdckdint.h"],
  ].filter((name) => /^[a-z]\w*$/.test(name) && !/_t$|^once_flag$/.test(name));
  assert.ok(added.length > 200);
  const missing = added.filter((name) => {
    const parameters = names.get(name)?.[1];
    if (name === "unreachable") return parameters?.length !== 0;
    return !parameters?.length || parameters.some(([, label]) => !label);
  });
  assert.deepEqual(missing, []);
  assert.equal(
    shown(names, "strfromd"),
    "int | char *restrict buffer, size_t size, const char *restrict format, double value",
  );
  assert.equal(
    shown(names, "ckd_add"),
    "bool | type1 *result, type2 a, type3 b",
  );
  // An older program can have a function of that name.
  const own = newDoc("own.c", "int pown(int number, int times);");
  assert.equal(
    shown(signatures(own, []), "pown"),
    "int | int number, int times",
  );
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

test("find the call from its name only when asked, and highlight no argument then", () => {
  const src = "f(realloc(p, 2), realloc);";
  const at = (pos: number, onName: boolean) =>
    callAt(
      cppLanguage.parser.parse(src),
      (a, b) => src.slice(a, b),
      pos,
      signatures(newDoc("x.c"), []),
      onName,
    );
  assert.equal(at(4, false), undefined);
  for (const pos of [2, 4, 9]) assert.equal(at(pos, true)?.name, "realloc");
  assert.equal(at(4, true)?.active, -1);
  assert.equal(at(4, true)?.labels.length, 2);
  // Inside the arguments, and on a name that is not called.
  assert.equal(at(13, true)?.active, 1);
  assert.equal(at(20, true), undefined);
});

test("a saved Hold Alt becomes Hold Ctrl, and other choices stay", () => {
  assert.deepEqual(
    ["Hold Alt", undefined, "Automatic", "Off"].map(restoreParameterHelp),
    ["Hold Ctrl", "Hold Ctrl", "Automatic", "Off"],
  );
});

const shown = (names: ReturnType<typeof signatures>, name: string) => {
  const [result, parameters] = names.get(name) ?? ["missing", []];
  return `${result} | ${parameters.map(([text]) => text).join(", ")}`;
};

test("read headers written for C++ too, and leave out macros that only export", () => {
  const header = newDoc(
    "api.h",
    `#ifdef __cplusplus
extern "C" {
#endif
API_EXPORT int first(int a);
JSON_PUBLIC(char *) print(const Item *item);
JSON_PUBLIC(void) clear(Item *item);
#include "more.h"
#ifdef __cplusplus
}
#endif
FILE *last(const char *path);
`,
  );
  const more = newDoc("more.h", "extern void inside(double x);");
  const names = signatures(newDoc("a.c", '#include "api.h"'), [header, more]);
  assert.equal(shown(names, "first"), "int | int a");
  assert.equal(shown(names, "print"), "char * | const Item *item");
  assert.equal(shown(names, "clear"), "void | Item *item");
  assert.equal(shown(names, "inside"), "void | double x");
  assert.equal(shown(names, "last"), "FILE * | const char *path");
});

test("find a header in a folder that the include does not name, unless two fit", () => {
  const file = newDoc("src/app.c", "#include <lib/list.h>\n#include <twice.h>");
  const names = signatures(file, [
    newDoc("include/lib/list.h", "int push(int value);"),
    newDoc("other/list.h", "int push(int wrong, int one);"),
    newDoc("a/twice.h", "int unclear(int a);"),
    newDoc("b/twice.h", "int unclear(int b);"),
  ]);
  assert.equal(shown(names, "push"), "int | int value");
  assert.ok(!names.has("unclear"));
});

test("a library's functions come from its list, and only for files that include it", () => {
  const list = (id: string) =>
    new Map<string, Signature>(
      Object.entries(
        JSON.parse(readFileSync(`libraries/signatures/${id}.json`, "utf8")),
      ),
    );
  const library = (header: string) =>
    header === "mpfr.h" ? [list("gmp"), list("mpfr")] : [];
  const source = "#include <mpfr.h>\n";
  const read = (code: string, headers = [] as ReturnType<typeof newDoc>[]) =>
    signatures(newDoc("a.c", code), headers, undefined, library);
  assert.equal(
    shown(read(source), "mpfr_rec_sqrt"),
    "int | mpfr_t rop, mpfr_t op, mpfr_rnd_t rnd",
  );
  assert.equal(shown(read(source), "mpz_init"), "void | mpz_t x");
  assert.ok(!read("#include <math.h>").has("mpfr_rec_sqrt"));
  // The project's own header wins, but not when it only repeats the types.
  const own = newDoc(
    "mpfr.h",
    "int mpfr_rec_sqrt(mpfr_ptr, mpfr_srcptr, mpfr_rnd_t);\nint mpfr_add(int mine);",
  );
  const names = read(source, [own]);
  assert.equal(names.get("mpfr_rec_sqrt")?.[1][0][1], "rop");
  assert.equal(shown(names, "mpfr_add"), "int | int mine");
});
