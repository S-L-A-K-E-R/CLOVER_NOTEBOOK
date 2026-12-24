// Clang in Node, for tests of what depends on its answers. It has the C++
// library of the compiler package, which is enough for that.
// @ts-expect-error The package has no types for this part.
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import type { Look } from "../src/editor/clangSymbols.ts";

export async function startClang() {
  const toolchain = await createToolchain();
  const runtime = toolchain.runtime;
  const run = runtime.run.bind(runtime);
  let action = "";
  const answered = new Error("answered");
  runtime.run = async (module: unknown, out: unknown, ...args: string[]) => {
    if (args[0] !== "clang") return run(module, out, ...args);
    await run(
      module,
      out,
      ...args.map((arg) => (arg === "-emit-obj" ? action : arg)),
    );
    throw answered;
  };
  let asked = 0;
  return {
    asked: () => asked,
    async understand({ fileName, code, files, language, only }: Look) {
      asked++;
      action = only === "mistakes" ? "-fsyntax-only" : "-ast-dump";
      const { raw } = await toolchain.captureCompilerOutput(() =>
        runtime
          .compileArtifact(code, {
            language: language === "c++" ? "CPP" : "C",
            fileName,
            cppVersion: "c++23",
            cVersion: "c17",
            workspaceFiles: files,
            compileArgs: [
              "-I.",
              "-w",
              "-fexceptions",
              "-fcxx-exceptions",
              "-ferror-limit",
              "0",
              "-fno-spell-checking",
            ],
          })
          .catch((error: unknown) => {
            if (error !== answered) throw error;
          }),
      );
      return raw as string;
    },
  };
}
