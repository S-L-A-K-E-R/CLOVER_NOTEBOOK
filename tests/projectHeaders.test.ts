import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error The package has no types.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { diagnostics } from "../src/notebook.ts";
import { ownHeaderFlags } from "../src/runtime/projectHeaders.ts";

const { runtime, captureCompilerOutput } = await createToolchain();
async function problems(files: Record<string, string>, main: string) {
  const workspaceFiles = Object.entries(files).map(([path, content]) => ({
    path,
    content,
  }));
  const { raw } = await captureCompilerOutput(() =>
    runtime.compileArtifact(main, {
      language: main.includes("<vector>") ? "CPP" : "C",
      fileName: main.includes("<vector>") ? "src/main.cpp" : "src/main.c",
      workspaceFiles,
      compileArgs: ["-I.", "-Wall", ...ownHeaderFlags(workspaceFiles)],
    }),
  );
  return diagnostics(raw)
    .problems.filter(({ severity }) => severity !== "note")
    .map(({ file, line, severity }) => `${file}:${line} ${severity}`);
}

test("Clang reports mistakes in headers of the project's include folder", async () => {
  const files = {
    "include/list.h":
      '#include "deep/item.h"\nstatic inline int *first(void) { return 3; }\n',
    "include/deep/item.h":
      "static inline int item(void) { int unused; return 1; }\n",
  };
  const use = "int main(void) { return item() + !first(); }\n";
  const expected = ["include/deep/item.h:1 warning", "include/list.h:2 error"];
  for (const name of ['"list.h"', "<list.h>", "<vector>\n#include <list.h>"])
    assert.deepEqual(
      (await problems(files, `#include ${name}\n${use}`)).sort(),
      expected,
      name,
    );
});

test("the compiler's own headers stay quiet beside a project's include folder", async () => {
  const files = { "include/list.h": "int item(void);\n" };
  const use = '#include "list.h"\nint main(void) { return 0; }\n';
  assert.deepEqual(await problems(files, "#include <stdio.h>\n" + use), []);
  assert.deepEqual(await problems(files, "#include <vector>\n" + use), []);
});
