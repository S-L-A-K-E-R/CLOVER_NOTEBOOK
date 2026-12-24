// Packs the C and C++ library for C++ programs into one file that the browser
// downloads the first time it builds C++. See src/runtime/cppToolchain.ts.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { gzipSync, zipSync } from "fflate";
import {
  cppSupport,
  cppRoot,
  cppToolArguments,
  mountCpp,
} from "../src/runtime/cppToolchain.ts";

const packageFolder = "node_modules/wasi-sysroot-wasm32-wasip1/";
const target = "wasm32-wasip1";
const read = (path) => readFileSync(path, "utf8");

function folder(from, to, files, skipped = []) {
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (skipped.includes(entry.name)) continue;
    const path = `${from}/${entry.name}`;
    if (entry.isDirectory()) folder(path, `${to}/${entry.name}`, files);
    else files[`${to}/${entry.name}`] = new Uint8Array(readFileSync(path));
  }
}

function replaceOnce(text, before, after) {
  if (text.split(before).length !== 2)
    throw Error(`Check the settings of the C++ library: ${before}`);
  return text.replace(before, after);
}

function sysroot() {
  const files = {};
  const include = `${packageFolder}include/${target}`;
  folder(include, "include", files, ["eh", "noeh", "c++"]);
  // "eh" is the variant with exceptions.
  folder(`${include}/eh`, "include", files, ["mach-o"]);
  const settings = "include/c++/v1/__config_site";
  let site = new TextDecoder().decode(files[settings]);
  // Say what is wrong when a check of the library fails, then stop.
  site = replaceOnce(
    site,
    "_LIBCPP_ASSERTION_SEMANTIC_DEFAULT 2",
    "_LIBCPP_ASSERTION_SEMANTIC_DEFAULT (1 << 5)",
  );
  // A web page can't start threads, so parallel algorithms take one step at a
  // time.
  site = replaceOnce(
    site,
    "_LIBCPP_PSTL_BACKEND_STD_THREAD",
    "_LIBCPP_PSTL_BACKEND_SERIAL",
  );
  files[settings] = new TextEncoder().encode(site);
  // int_fast16_t is an int here, but the compiler's own names say short, so
  // SCNdFAST16 would fill only half of the variable.
  const formats = "include/__header_inttypes.h";
  const text = new TextDecoder().decode(files[formats]);
  if (!text.includes("INT_FAST16_FMT"))
    throw Error(`Check the formats of int_fast16_t in ${formats}.`);
  files[formats] = new TextEncoder().encode(
    text.replaceAll("INT_FAST16_FMT", "INT32_FMT"),
  );
  const library = `${packageFolder}lib/${target}/`;
  for (const name of [
    "crt1.o",
    "libc.a",
    "libc-printscan-long-double.a",
    "libsetjmp.a",
    "libwasi-emulated-signal.a",
    "libwasi-emulated-process-clocks.a",
    "eh/libc++.a",
    "eh/libc++abi.a",
    "eh/libc++experimental.a",
    "eh/libunwind.a",
  ])
    files["lib/" + name.replace("eh/", "")] = new Uint8Array(
      readFileSync(library + name),
    );
  return files;
}

// Many small, similar headers become 40 percent smaller in one stream than each
// on its own. A fixed date gives identical builds identical checksums.
const pack = (files) =>
  gzipSync(zipSync(files, { level: 0, mtime: "2000-01-01" }), {
    level: 9,
    mtime: 0,
  });

async function compileSupport(files) {
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    mountCpp(runtime.memfs, pack(files));
    const run = runtime.run.bind(runtime);
    runtime.run = (module, out, ...args) =>
      run(module, out, ...cppToolArguments(args));
    const { error, raw } = await toolchain.captureCompilerOutput(() =>
      runtime.compile({
        language: "CPP",
        input: "clover.cpp",
        obj: "clover.o",
        code: read("scripts/cpp-support.cpp"),
        compileArgs: ["-std=c++20", "-Os"],
      }),
    );
    if (error)
      throw Error("scripts/cpp-support.cpp does not compile.\n" + raw, {
        cause: error,
      });
    return runtime.memfs.getFileContents("clover.o").slice();
  } finally {
    toolchain.dispose();
  }
}

function fingerprint() {
  const hash = createHash("sha256");
  for (const path of [
    "node_modules/@live-codes/clang-wasm/package.json",
    packageFolder + "package.json",
    "scripts/cpp-support.cpp",
    "scripts/cpp-sysroot.mjs",
    "src/runtime/cppToolchain.ts",
  ])
    hash.update(readFileSync(path));
  return hash.digest("hex");
}

// Writes the archive into `folder` and returns what cpp.json says about it.
export async function prepareCpp(destination) {
  const cached = `.cache/cpp/${fingerprint()}.gz`;
  let archive;
  try {
    archive = readFileSync(cached);
  } catch {
    console.log("Packing the C++ library…");
    const files = sysroot();
    files[cppSupport.slice(cppRoot.length + 1)] = await compileSupport(files);
    archive = pack(files);
    mkdirSync(".cache/cpp", { recursive: true });
    writeFileSync(cached, archive);
  }
  const file = "lib/cpp.zip.bin";
  mkdirSync(destination + "lib", { recursive: true });
  writeFileSync(destination + file, archive);
  return {
    file,
    bytes: archive.length,
    hash: createHash("sha256").update(archive).digest("hex"),
  };
}

export const cppNotice = () =>
  [
    "The C++ library is LLVM's libc++, libc++abi and libunwind, and the C library is wasi-libc, as packaged in wasi-sysroot-wasm32-wasip1.",
    read(packageFolder + "NOTICE"),
    read(packageFolder + "LICENSE"),
  ].join("\n\n");
