import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error The package has no types.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { cell, defaults } from "../src/model.ts";
import { diagnostics, planNotebook } from "../src/notebook.ts";
import {
  restoreStrictness,
  strictnessLevels,
  warningFlags,
  type Strictness,
} from "../src/strictness.ts";
import { findingsAt, samples } from "../src/workbench/setup/sample.ts";

const toolchain = await createToolchain();
async function warnings(
  code: string,
  cpp: boolean,
  strictness: Strictness,
  notebook = false,
) {
  const { raw } = await toolchain.captureCompilerOutput(() =>
    toolchain.runtime.compile({
      language: cpp ? "CPP" : "C",
      input: cpp ? "main.cpp" : "main.c",
      code,
      obj: "main.o",
      workspaceFiles: [],
      compileArgs: [
        "-fgnuc-version=4.2.1",
        cpp ? "-std=c++23" : "-std=c17",
        ...warningFlags(strictness, notebook),
      ],
    }),
  );
  return diagnostics(raw)
    .problems.filter(({ severity }) => severity !== "note")
    .map(({ line, message }) => ({
      line,
      message: message.replace(/ \[-W.*\]$/, ""),
    }));
}
const byLine = (a: { line: number }, b: { line: number }) => a.line - b.line;

test("the example of the setup window shows exactly what Clang reports at each level", async () => {
  for (const language of ["c", "c++"] as const)
    for (const strictness of strictnessLevels)
      assert.deepEqual(
        (
          await warnings(samples[language].code, language === "c++", strictness)
        ).sort(byLine),
        findingsAt(samples[language], strictness)
          .map(({ line, message }) => ({ line, message }))
          .sort(byLine),
        `${language}, ${strictness}`,
      );
});

test("a notebook gets no warnings about the code around its cells or for later cells", async () => {
  const cells = [
    cell("declarations", "static int twice(int x) { return 2 * x; }"),
    cell("code", "int total = 4;"),
  ];
  const first = planNotebook(cells);
  // Run a second time, the same declaration is inside the first one's scope.
  const again = planNotebook(cells, 1, first.steps);
  for (const { source } of [first, again])
    assert.deepEqual(await warnings(source, false, "expert", true), []);
});

test("the old switch for extra warnings becomes a level", () => {
  assert.equal(restoreStrictness({ warnings: true }), "strict");
  assert.equal(restoreStrictness({ warnings: false }), "relaxed");
  assert.equal(restoreStrictness({ strictness: "balanced" }), "balanced");
  assert.equal(
    restoreStrictness({ strictness: "expert", warnings: false }),
    "expert",
  );
  assert.equal(restoreStrictness({ strictness: "unknown" }), "strict");
  assert.equal(defaults.strictness, "relaxed");
});
