// Packs a newer C library and a C++ library into two files. The browser downloads
// the first with the first program in C23, and both with the first in C++. See
// src/runtime/modernToolchain.ts.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { gzipSync, zipSync } from "fflate";
import {
  c23Library,
  cppSupport,
  modernRoot,
  modernToolArguments,
  mountModern,
} from "../src/runtime/modernToolchain.ts";

const packageFolder = "node_modules/wasi-sysroot-wasm32-wasip1/";
const c23Package = "node_modules/c23-compat/";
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

// Packs compiled files like the ar tool, which the compiler package lacks. A
// program then gets only the files that it uses, and can define a function of
// the same name itself.
function staticLibrary(objects) {
  const text = (value) => new TextEncoder().encode(value);
  const longNames = objects.map(({ name }) => name + "/\n");
  const entry = (name, bytes) => [
    text(
      name.padEnd(16) +
        "0".padEnd(12) +
        "0".padEnd(6).repeat(2) +
        "644".padEnd(8) +
        String(bytes.length).padEnd(10) +
        "`\n",
    ),
    bytes,
    text(bytes.length % 2 ? "\n" : ""),
  ];
  let start = 0;
  return Buffer.concat([
    text("!<arch>\n"),
    ...entry("//", text(longNames.join(""))),
    ...objects.flatMap(({ bytes }, i) => {
      const name = "/" + start;
      start += longNames[i].length;
      return entry(name, bytes);
    }),
  ]);
}

// Compiles files of our own with the new library.
async function withToolchain(archives, work) {
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    for (const archive of archives) mountModern(runtime.memfs, archive);
    const run = runtime.run.bind(runtime);
    runtime.run = (module, out, ...args) =>
      run(module, out, ...modernToolArguments(args, true));
    const attempt = async (what, action) => {
      const { error, raw } = await toolchain.captureCompilerOutput(action);
      if (error)
        throw Error(`${what} does not compile.\n${raw}`, { cause: error });
    };
    return await work({
      compile: (options) =>
        attempt(options.input, () => runtime.compile(options)),
      read: (path) => runtime.memfs.getFileContents(path).slice(),
    });
  } finally {
    toolchain.dispose();
  }
}

const compileCppSupport = (archives) =>
  withToolchain(archives, async ({ compile, read: result }) => {
    await compile({
      language: "CPP",
      input: "clover.cpp",
      obj: "clover.o",
      code: read("scripts/cpp-support.cpp"),
      compileArgs: ["-std=c++20", "-Os"],
    });
    return result("clover.o");
  });

// The package has a compiled library too, but for an older C library, whose
// int_fast16_t has another size.
const compileC23 = (archives) =>
  withToolchain(archives, async ({ compile, read: result }) => {
    const objects = [];
    for (const unit of readdirSync(c23Package + "units").sort()) {
      const folder = `${c23Package}units/${unit}/src/`;
      if (unit === "LICENSE") continue;
      const names = readdirSync(folder).sort();
      const workspaceFiles = names
        .filter((name) => name.endsWith(".h"))
        .map((path) => ({ path, content: read(folder + path) }));
      for (const name of names.filter((path) => path.endsWith(".c"))) {
        const obj = `${unit}-${name}.o`;
        await compile({
          language: "C",
          input: name,
          obj,
          code: read(folder + name),
          workspaceFiles,
          compileArgs: [
            "-fgnuc-version=4.2.1",
            "-std=c23",
            "-O2",
            // Unused functions can then be left out of the finished program.
            "-fvisibility=hidden",
          ],
        });
        objects.push({ name: obj, bytes: result(obj) });
      }
    }
    return staticLibrary(objects);
  });

function fingerprint() {
  const hash = createHash("sha256");
  for (const path of [
    "node_modules/@live-codes/clang-wasm/package.json",
    packageFolder + "package.json",
    c23Package + "package.json",
    "scripts/cpp-support.cpp",
    "scripts/modern-sysroot.mjs",
    "src/runtime/modernToolchain.ts",
  ])
    hash.update(readFileSync(path));
  return hash.digest("hex");
}

async function build() {
  console.log("Packing the C23 and C++ libraries…");
  const files = sysroot();
  folder(c23Package + "dist/c23-compat/include", "c23", files);
  // The package leaves this one out, because its own compiler has no setjmp.
  files["c23/setjmp.h"] = Buffer.from(
    "#pragma once\n#include_next <setjmp.h>\n#define __STDC_VERSION_SETJMP_H__ 202311L\n",
  );
  const isCpp = (name) => /^(include\/|lib\/lib)(c\+\+|unwind)/.test(name);
  const part = (cpp) =>
    Object.fromEntries(
      Object.entries(files).filter(([name]) => isCpp(name) === cpp),
    );
  const cFiles = part(false);
  const cppFiles = part(true);
  const inside = (path) => path.slice(modernRoot.length + 1);
  cFiles[inside(c23Library)] = await compileC23([pack(cFiles)]);
  const c = pack(cFiles);
  cppFiles[inside(cppSupport)] = await compileCppSupport([c, pack(cppFiles)]);
  return { c, cpp: pack(cppFiles) };
}

// Writes the archives into `destination` and returns what modern.json says about
// them.
export async function prepareModern(destination) {
  const cache = `.cache/modern/${fingerprint()}/`;
  let archives;
  try {
    archives = {
      c: readFileSync(cache + "c.gz"),
      cpp: readFileSync(cache + "cpp.gz"),
    };
  } catch {
    archives = await build();
    mkdirSync(cache, { recursive: true });
    for (const [name, archive] of Object.entries(archives))
      writeFileSync(`${cache}${name}.gz`, archive);
  }
  mkdirSync(destination + "lib", { recursive: true });
  return Object.fromEntries(
    Object.entries(archives).map(([name, archive]) => {
      const file = `lib/${name}.zip.bin`;
      writeFileSync(destination + file, archive);
      return [
        name,
        {
          file,
          bytes: archive.length,
          hash: createHash("sha256").update(archive).digest("hex"),
        },
      ];
    }),
  );
}

export const modernNotice = () =>
  [
    "The C++ library is LLVM's libc++, libc++abi and libunwind, and the C library is wasi-libc, as packaged in wasi-sysroot-wasm32-wasip1.",
    read(packageFolder + "NOTICE"),
    read(packageFolder + "LICENSE"),
  ].join("\n\n");
