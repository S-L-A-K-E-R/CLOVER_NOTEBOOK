import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error The package has no types.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { readableC } from "../src/editor/cSyntax.ts";
import { explainLinks } from "../src/editor/linker.ts";
import { outlineFunctions } from "../src/editor/outline.ts";
import { newDoc } from "../src/model.ts";
import { diagnostics } from "../src/notebook.ts";
import { coverSource } from "../src/runtime/coverage.ts";
import { instrument } from "../src/runtime/instrument.ts";
import { profileSource } from "../src/runtime/profiler.ts";
import { watchSource } from "../src/runtime/watch.ts";

const toolchain = await createToolchain();
async function errors(code: string) {
  const { raw } = await toolchain.captureCompilerOutput(() =>
    toolchain.runtime.compile({
      language: "C",
      input: "main.c",
      code,
      obj: "main.o",
      workspaceFiles: [],
      compileArgs: ["-fgnuc-version=4.2.1", "-std=c23"],
    }),
  );
  return diagnostics(raw)
    .problems.filter(({ severity }) => /error/.test(severity))
    .map(({ message }) => message);
}
test("the compiler of these tests finds mistakes", async () => {
  assert.equal((await errors("typeof(int) a = ;")).length, 1);
});

const tools = {
  coverage: coverSource,
  profiler: profileSource,
  visualizer: instrument,
  variables: watchSource,
};

// What stands outside of main and what stands inside of it.
const forms: Record<string, [outside: string, inside: string]> = {
  typeof: [
    "",
    "int a = 1; typeof(a) b = 2; typeof(int *) c = &b; typeof(typeof(a) *) d = c; a = *d;",
  ],
  typeof_unqual: ["", "const int a = 1; typeof_unqual(a) b = 0; b++;"],
  "the type of nullptr": ["", "typeof(nullptr) a = nullptr; int *b = a;"],
  "a returned typeof": [
    "static typeof(int) three(void) { return 3; }",
    "int a = three(); a++;",
  ],
  "a cast to typeof": [
    "",
    "int a = (typeof(a))3.5; a = sizeof(typeof(a)); a++;",
  ],
  _BitInt: [
    "unsigned _BitInt(9) half(typeof(int) *p) { return *p / 2; }",
    "int a = 8; _BitInt(12) b = 3; unsigned _BitInt(9) c = half(&a); b++; c++;",
  ],
  alignas: [
    "struct line { alignas(16) char text[3]; int size; };",
    "struct line a = {}; alignas(16) int b = 3; _Alignas(double) char c[8] = {}; a.size = b; c[0]++;",
  ],
  attributes: [
    "[[deprecated]] typedef int old; [[nodiscard]] static int f([[maybe_unused]] int a) { return 1; }",
    "[[maybe_unused]] int a = f(2); switch (a) { case 1: a = 4; [[fallthrough]]; default: a++; }",
  ],
  "labels before a brace and a declaration": [
    "",
    "switch (start) { case 1: int a = 3; start = a; break; case 2: default: }",
  ],
  "an underlying type": [
    "enum level : unsigned char { low, high }; enum later : long; enum later : long { last };",
    "enum level a = high; a = low;",
  ],
  "other words": [
    "constexpr int size = 0b11; thread_local int own; static_assert(size == 3); int any(...) { return 1; }",
    "int a[size] = {}; int *b = nullptr; for (auto i = 0; i < size; i++) a[i] = 1'000'000 + any(i, b); own++; bool c = true; c = !c;",
  ],
  _Generic: [
    "",
    "double a = _Generic(1.0, float: 1.0, default: start + 2) + 1; a++;",
  ],
};

for (const [name, [outside, inside]] of Object.entries(forms))
  test(`the analysis tools understand ${name}`, async () => {
    const source = `#include <stdio.h>\n${outside}\nint main(void) {\n  int start = 1;\n  ${inside.replaceAll("; ", ";\n  ")}\n  printf("%d\\n", start);\n  return 0;\n}\n`;
    assert.deepEqual(await errors(source), [], "the example itself");
    for (const [tool, prepare] of Object.entries(tools))
      assert.deepEqual(
        await errors(prepare(source, "main.c", false).code),
        [],
        tool,
      );
  });

test("code is only rewritten for parsing, at the same places", () => {
  const same = [
    'char *a = "typeof(x) case 1: }";',
    "// alignas(16) int a;\n/* l: } */",
    "int a = b ? c : d;",
    "struct { int a : 3; unsigned b : 2; };",
    "switch (a) { case 1: b(); break; default: return; }",
    "int typeof_x = 1; int n = '(';",
    "typeof(unfinished",
  ];
  for (const source of same) assert.equal(readableC(source), source);
  assert.equal(readableC("typeof(')') a;"), "typeof_____ a;");
  assert.equal(readableC("{ end: }"), "{ end:;}");
  assert.equal(readableC("{ end:\n\n}"), "{ end:;\n}");
});

test("functions with the types of C23 are in the outline and found by the linker", () => {
  const source =
    "typeof(int) one(void) { return 1; }\n" +
    "unsigned _BitInt(12) two(void) { alignas(8) int a = 2; return a; }\n" +
    "[[nodiscard]] int three(void) { return 3; }\n";
  assert.deepEqual(
    outlineFunctions(source).map(({ name }) => name),
    ["one", "two", "three"],
  );
  const main = newDoc("main.c", "int main(void) { return one(); }"),
    numbers = newDoc("numbers.c", source);
  const raw = "wasm-ld: error: build/0001.o: undefined symbol: one";
  const { report } = explainLinks(
    diagnostics(raw).problems,
    raw,
    [main],
    [main, numbers],
  );
  assert.deepEqual(report?.suggested, [numbers.id]);
});
