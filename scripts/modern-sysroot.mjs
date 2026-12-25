// Packs a newer C library and a C++ library into two files. The browser downloads
// the first with the first program in C23, and both with the first in C++. See
// src/runtime/modernToolchain.ts.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { gzipSync, zipSync } from "fflate";
import { libraryFile } from "./libraries.mjs";
import {
  c23Library,
  cppSupport,
  modernRoot,
  modernToolArguments,
  mountModern,
  threads,
  timeZones,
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
  return text.replace(before, () => after);
}

// Headers that the library does not have yet, and the ones of its own that offer
// a part of them.
const ourHeaders = "src/headers/cpp";
const additions = {
  chrono: ["clock_cast", "local_time_format", "chrono_parse"],
  functional: ["move_only_function"],
  iterator: ["const_iterator"],
  ranges: [
    "as_const_view",
    "cartesian_product_view",
    "chunk_view",
    "slide_view",
  ],
  version: ["version"],
};
// A loop that reads an atomic variable until another thread changes it must let
// that thread go on, see scripts/threads.cpp.
const reads = {
  "support/c11.h":
    /(?<!= )\b__c11_atomic_(load|exchange|compare_exchange_(strong|weak))\(/g,
  "atomic_ref.h":
    /(?<!= )\b__atomic_(load|exchange|compare_exchange)\((?=__ptr)/g,
};
function addOurHeaders(files) {
  const library = "include/c++/v1/";
  const encoder = new TextEncoder();
  const change = (path, edit) => {
    files[path] = encoder.encode(edit(new TextDecoder().decode(files[path])));
  };
  const own = {};
  folder(ourHeaders, "include/c++/v1", own);
  for (const [path, bytes] of Object.entries(own)) {
    if (files[path]) throw Error(`The C++ library has its own ${path} now.`);
    files[path] = bytes;
  }
  for (const [header, parts] of Object.entries(additions))
    change(
      library + header,
      (text) =>
        text +
        parts.map((part) => `\n#include <__clover/${part}.h>`).join("") +
        "\n",
    );
  for (const [header, read] of Object.entries(reads))
    change(library + "__atomic/" + header, (text) => {
      if (!read.test(text)) throw Error(`Check the reads in ${header}.`);
      return (
        "#include <__clover/spin.h>\n" +
        text.replace(read, (name) => `__clover_spinning(), ${name}`)
      );
    });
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
  // Threads take turns, so parallel algorithms are faster without them.
  site = replaceOnce(
    site,
    "_LIBCPP_PSTL_BACKEND_STD_THREAD",
    "_LIBCPP_PSTL_BACKEND_SERIAL",
  );
  // scripts/timezones.cpp has the part that the library is built without.
  site = replaceOnce(
    site,
    "_LIBCPP_HAS_TIME_ZONE_DATABASE 0",
    "_LIBCPP_HAS_TIME_ZONE_DATABASE 1",
  );
  files[settings] = new TextEncoder().encode(site);
  addOurHeaders(files);
  // int_fast16_t is an int here, but the compiler's own names say short, so
  // SCNdFAST16 would fill only half of the variable.
  const formats = "include/__header_inttypes.h";
  const text = new TextDecoder().decode(files[formats]);
  if (!text.includes("INT_FAST16_FMT"))
    throw Error(`Check the formats of int_fast16_t in ${formats}.`);
  files[formats] = new TextEncoder().encode(
    text.replaceAll("INT_FAST16_FMT", "INT32_FMT"),
  );
  // The C library is built for one thread. There, errno is an ordinary variable,
  // of which scripts/threads.cpp keeps a value for each thread. That file
  // also has pthread_exit.
  const adapt = (path, before, after) => {
    const text = new TextDecoder().decode(files[path]);
    files[path] = new TextEncoder().encode(replaceOnce(text, before, after));
  };
  adapt(
    "include/errno.h",
    "extern _Thread_local int errno;",
    "extern int errno;",
  );
  adapt(
    "include/pthread.h",
    "int pthread_join(pthread_t, void **);\n#else\n#define pthread_create",
    "int pthread_join(pthread_t, void **);\n_Noreturn void pthread_exit(void *);\n#else\n#define pthread_create",
  );
  // scripts/temporary-files.c has these.
  const guard =
    "#ifdef __wasilibc_unmodified_upstream /* WASI has no temp directories */\n";
  for (const first of ["#define TMP_MAX", "char *tmpnam"])
    adapt("include/stdio.h", guard + first, "#if 1\n" + first);
  // Waits forever for a semaphore when exactly no time is left, because it takes
  // 0 for no limit. That is likely where clocks are coarse, as in Firefox.
  adapt(
    "include/c++/v1/__atomic/atomic_sync_timed.h",
    "(__rel_time_) - __elapsed).count());",
    "(__rel_time_) - __elapsed).count()) + 1;",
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

const support = ["scripts/threads.cpp", "scripts/cpp-support.cpp"];
const compileSupport = (archives) =>
  withToolchain(archives, async ({ compile, read: result }) => {
    const objects = [];
    for (const source of support) {
      await compile({
        language: "CPP",
        input: source.split("/")[1],
        obj: "clover.o",
        code: read(source),
        compileArgs: ["-std=c++20", "-Os"],
      });
      objects.push(result("clover.o"));
    }
    return objects;
  });

// Its database is one long text in the program.
const zoneSource = "scripts/timezones.cpp";
const zoneData = libraryFile("tzdata/tzdata.zi");
const compileTimeZones = (archives) =>
  withToolchain(archives, async ({ compile, read: result }) => {
    await compile({
      language: "CPP",
      input: "timezones.cpp",
      obj: "timezones.o",
      code: replaceOnce(
        read(zoneSource),
        "= TZDATA;",
        `= R"zones(${read(zoneData)})zones";`,
      ),
      compileArgs: ["-std=c++23", "-Os"],
    });
    return staticLibrary([
      { name: "timezones.o", bytes: result("timezones.o") },
    ]);
  });

const temporaryFiles = "scripts/temporary-files.c";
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
    await compile({
      language: "C",
      input: "temporary-files.c",
      obj: "temporary-files.o",
      code: read(temporaryFiles),
      compileArgs: ["-std=gnu23", "-Os"],
    });
    objects.push({
      name: "temporary-files.o",
      bytes: result("temporary-files.o"),
    });
    return staticLibrary(objects);
  });

function fingerprint() {
  const headers = {};
  folder(ourHeaders, ourHeaders, headers);
  const hash = createHash("sha256");
  for (const path of [
    "node_modules/@live-codes/clang-wasm/package.json",
    packageFolder + "package.json",
    c23Package + "package.json",
    ...support,
    temporaryFiles,
    zoneSource,
    zoneData,
    ...Object.keys(headers).sort(),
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
  [cFiles[inside(threads)], cppFiles[inside(cppSupport)]] =
    await compileSupport([pack(cFiles), pack(cppFiles)]);
  cppFiles[inside(timeZones)] = await compileTimeZones([
    pack(cFiles),
    pack(cppFiles),
  ]);
  const c = pack(cFiles);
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
