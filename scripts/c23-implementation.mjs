// C23 as programs in Clover Notebook get it, for the C23 tests of glibc and GCC,
// which `pnpm independent` in the C23_compat repository runs. After a build here,
// run there:
//   node scripts/independent.ts --toolchain <this repository>/scripts/c23-implementation.mjs
import { readFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import {
  c23Headers,
  modernToolArguments,
  mountModern,
} from "../src/runtime/modernToolchain.ts";

const assets = new URL("../public/toolchain/", import.meta.url);
const read = (name) => readFileSync(new URL(name, assets));
const manifest = JSON.parse(read("modern.json"));
const version = JSON.parse(read("runtime-manifest.v1.json")).version;

// Where the package reports each command that it runs.
const commandLine = /^\x1b\[1;93m>.*\n/gm;

// The files of a tree of folders, by path.
function flat(tree, folder = "", files = new Map()) {
  for (const [name, content] of Object.entries(tree))
    if (typeof content === "string" || content instanceof Uint8Array)
      files.set(folder + name, content);
    else flat(content, `${folder}${name}/`, files);
  return files;
}

// Every toolchain of this package shares one runtime, so prepare it once.
let prepared;
const prepare = () => (prepared ??= prepareCompiler());
async function prepareCompiler() {
  const toolchain = await createToolchain();
  const { runtime } = toolchain;
  await runtime.ready;
  mountModern(runtime.memfs, read(manifest.c.file));
  const run = runtime.run.bind(runtime);
  runtime.run = (module, out, ...args) =>
    run(
      module,
      out,
      ...(args[0] === "wasm-ld" ? modernToolArguments(args, false) : args),
    );

  let mounted = new Map();
  function mount(files) {
    for (const path of mounted.keys())
      if (!files.has(path)) runtime.memfs.removeFile(path);
    for (const [path, content] of files)
      if (mounted.get(path) !== content) {
        // An older file of another size would keep its end.
        if (runtime.memfs.hasFile(path)) runtime.memfs.removeFile(path);
        toolchain.addFile(path, content);
      }
    mounted = files;
  }

  async function clang(args, tree) {
    const files = flat(tree);
    mount(files);
    const results = new Set();
    const output = args[args.indexOf("-o") + 1];
    const work = async () => {
      const module = await runtime.getModule(runtime.assetUrls.clang);
      const start = (...rest) => run(module, true, "clang", ...rest);
      if (args.some((arg) => /^-(E|c|S|fsyntax-only)$/.test(arg))) {
        results.add(output);
        return start(...args);
      }
      const isSource = (arg, index) =>
        arg.endsWith(".c") && !/^-(o|I|include)$/.test(args[index - 1]);
      const sources = args.filter(isSource);
      const flags = args.filter(
        (arg, index) =>
          !isSource(arg, index) && arg !== "-o" && args[index - 1] !== "-o",
      );
      const objects = [];
      for (const [index, source] of sources.entries()) {
        const object = `object-${index}.o`;
        results.add(object);
        await start(...flags, "-c", source, "-o", object);
        objects.push(object);
      }
      results.add(output);
      await runtime.link(objects, output, "none", "C");
    };
    const { raw, error } = await toolchain.captureCompilerOutput(work);
    const made = {};
    for (const path of results)
      if (runtime.memfs.hasFile(path)) {
        made[path] = runtime.memfs.getFileContents(path).slice();
        runtime.memfs.removeFile(path);
      }
    // A crash of the compiler is not one of its answers.
    if (error && !/exited with code/.test(error.message)) throw error;
    return {
      ok: !error,
      output: raw.replace(commandLine, ""),
      files: { ...tree, ...made },
    };
  }

  return clang;
}

// With what Clover Notebook adds to its C library for C23, or without it.
export default async function implementation(withC23Library) {
  // What the app adds to the compiler's and to the linker's command. The
  // compiler's are for its inner command, which the driver takes after -Xclang.
  const added = modernToolArguments(["clang", "-std=c23"], false).slice(2);
  const headers = added.indexOf(c23Headers) - 1;
  added.splice(headers, 2);
  const compile = [
    "--sysroot=/modern",
    ...added.flatMap((argument) =>
      argument.startsWith("-D") ? [argument] : ["-Xclang", argument],
    ),
    ...(withC23Library ? ["-isystem", c23Headers] : []),
  ];
  return {
    name: `Clover Notebook (Clang ${version.replace("llvmorg-", "")})`,
    clang: await prepare(),
    compileFlags: [
      "--target=wasm32-wasip1",
      "-fno-color-diagnostics",
      ...compile,
    ],
    linkFlags: [],
    linkInputs: [],
    tree: {},
  };
}
