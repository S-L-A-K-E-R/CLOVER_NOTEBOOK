// Compiles the C files that are linked into some programs when they run: those
// with checks (see src/runtime/checkedBuild.ts) and those in the debugger (see
// src/runtime/debugger/debugBuild.ts).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { checksObject } from "../src/runtime/checkedBuild.ts";
import { debuggerObject } from "../src/runtime/debugger/debugBuild.ts";

const parts = {
  checks: { source: "scripts/memory-checks.c", object: checksObject },
  debugger: {
    source: "scripts/debugger.c",
    object: debuggerObject,
    options: ["-disable-red-zone"],
  },
};

export async function compileObject(name) {
  const { source, options = [] } = parts[name];
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    const { error, raw } = await toolchain.captureCompilerOutput(() =>
      runtime.compile({
        language: "C",
        input: name + ".c",
        obj: name + ".o",
        code: readFileSync(source, "utf8"),
        compileArgs: [
          "-std=gnu17",
          "-O2",
          "-ffreestanding",
          "-fno-builtin",
          ...options,
        ],
      }),
    );
    if (error || /warning:/.test(raw))
      throw Error(`${source} does not compile.\n${raw}`, { cause: error });
    return runtime.memfs.getFileContents(name + ".o").slice();
  } finally {
    toolchain.dispose();
  }
}

/** Writes the object into `destination` and `<name>.json` with its hash. */
export async function prepareObject(name, destination) {
  const { source, object: path } = parts[name];
  const hash = createHash("sha256");
  for (const input of [
    source,
    "scripts/run-objects.mjs",
    "node_modules/@live-codes/clang-wasm/package.json",
  ])
    hash.update(readFileSync(input));
  const cached = `.cache/run-objects/${name}-${hash.digest("hex")}.o`;
  let object;
  try {
    object = readFileSync(cached);
  } catch {
    object = await compileObject(name);
    mkdirSync(".cache/run-objects", { recursive: true });
    writeFileSync(cached, object);
  }
  const file = path + ".bin";
  writeFileSync(destination + file, object);
  writeFileSync(
    `${destination}${name}.json`,
    JSON.stringify({
      file,
      bytes: object.length,
      hash: createHash("sha256").update(object).digest("hex"),
    }),
  );
}
