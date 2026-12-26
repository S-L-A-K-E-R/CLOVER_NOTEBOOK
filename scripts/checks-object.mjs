// Compiles scripts/memory-checks.c, which is linked into programs that run with
// checks. See src/runtime/checkedBuild.ts.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { checksObject } from "../src/runtime/checkedBuild.ts";

const source = "scripts/memory-checks.c";

export async function compileChecks() {
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    const { error, raw } = await toolchain.captureCompilerOutput(() =>
      runtime.compile({
        language: "C",
        input: "memory-checks.c",
        obj: "checks.o",
        code: readFileSync(source, "utf8"),
        compileArgs: ["-std=gnu17", "-O2", "-ffreestanding", "-fno-builtin"],
      }),
    );
    if (error || /warning:/.test(raw))
      throw Error(`${source} does not compile.\n${raw}`, { cause: error });
    return runtime.memfs.getFileContents("checks.o").slice();
  } finally {
    toolchain.dispose();
  }
}

/** Writes the object into `destination` and returns what checks.json says. */
export async function prepareChecks(destination) {
  const hash = createHash("sha256");
  for (const path of [
    source,
    "scripts/checks-object.mjs",
    "node_modules/@live-codes/clang-wasm/package.json",
  ])
    hash.update(readFileSync(path));
  const cached = `.cache/checks/${hash.digest("hex")}.o`;
  let object;
  try {
    object = readFileSync(cached);
  } catch {
    object = await compileChecks();
    mkdirSync(".cache/checks", { recursive: true });
    writeFileSync(cached, object);
  }
  const file = checksObject + ".bin";
  writeFileSync(destination + file, object);
  return {
    file,
    bytes: object.length,
    hash: createHash("sha256").update(object).digest("hex"),
  };
}
