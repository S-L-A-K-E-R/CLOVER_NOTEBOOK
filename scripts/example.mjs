// Regenerate the bundled notebook output using the same Clang and WASI host as the IDE.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { readFileSync, writeFileSync } from "node:fs";
import { cell, serialize, emptyOutput } from "../src/model.ts";
import { planNotebook } from "../src/notebook.ts";
import { execute } from "../src/runtime/execute.ts";
import { libraryFile, prepareSources } from "./libraries.mjs";

await prepareSources();

const cells = [
  cell("markdown", "# Signal analysis"),
  cell(
    "code",
    `#include <math.h>
#include "plot.h"

double amplitude = 0.65;
for (int i = 0; i <= 240; i++) {
    double x = i / 20.0;
    plot("Signal A", x, sin(x));
    plot("Signal B", x, amplitude * cos(2 * x));
}`,
  ),
  cell("code", `printf("Peak-to-peak: %.2f\\n", 2 * amplitude);`),
];
const t = await createToolchain();
const plan = planNotebook(cells);
const { raw, error, result } = await t.captureCompilerOutput(() =>
  t.runtime.compileArtifact(plan.source, {
    language: "C",
    fileName: "notebook.c",
    compileArgs: [
      "-fgnuc-version=4.2.1",
      "-DCLOVER_NOTEBOOK",
      "-std=c17",
      "-O0",
    ],
    workspaceFiles: [
      {
        path: "plot.h",
        content: readFileSync(libraryFile("clover/plot/plot.h"), "utf8"),
      },
    ],
  }),
);
if (error) throw Error(raw);
let current;
await execute(
  {
    fileName: "notebook.c",
    bytes: result.bytes,
    args: [],
    files: [],
    notebook: { count: plan.steps.length, previous: [] },
  },
  {
    async: false,
    exchange() {
      throw Error("unexpected input");
    },
    send(e) {
      if (e.type === "cell")
        current = cells[plan.indices[e.index]].output = emptyOutput();
      if (e.type === "series") current.series = e.series;
      if (e.type === "output") current.text += e.text;
      if (e.type === "exit" && e.code !== 0) throw Error("Example failed");
    },
  },
);
writeFileSync("src/signals.ccnb", serialize({ cells }));
