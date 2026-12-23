// Libraries too large to compile on every Run. Each one is compiled here once
// with the packaged Clang, then linked into programs that include its headers.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { zipSync } from "fflate";

const vendor = (path) => "src/vendor/" + path;
const read = (path) => readFileSync(path, "utf8");

// Single-file libraries hold their implementation below their declarations.
// Programs get the declarations only: the implementation is already compiled,
// so the usual "#define X_IMPLEMENTATION" stays allowed and costs nothing.
function declarations(path, implementation, internal) {
  const source = read(vendor(path));
  const start = source.search(
    new RegExp(`^#if.*\\b${implementation}\\b.*\\n`, "m"),
  );
  if (start < 0) throw Error(`No implementation found in ${path}.`);
  const kept = source.slice(0, start);
  const open =
    kept.match(/^[ \t]*#[ \t]*if/gm).length -
    (kept.match(/^[ \t]*#[ \t]*endif/gm)?.length ?? 0);
  return (
    // A private copy per file cannot be linked, so ignore that request.
    (internal ? `#undef ${internal}\n` : "") + kept + "#endif\n".repeat(open)
  );
}
const implement = (macros, header) =>
  macros.map((macro) => `#define ${macro}\n`).join("") +
  `#include "${header}"\n`;

// Programs must see the same options as the compiled library.
const audioOptions = `#define MA_NO_DEVICE_IO
#define MA_NO_THREADING
#undef MA_API
`;
const unityOptions = `#ifndef UNITY_EXCLUDE_SETJMP_H
#define UNITY_EXCLUDE_SETJMP_H
#endif
#ifndef UNITY_SUPPORT_64
#define UNITY_SUPPORT_64
#endif
#ifndef UNITY_INCLUDE_DOUBLE
#define UNITY_INCLUDE_DOUBLE
#endif
`;

// headers: what programs can include.
// objects: C files to compile. They can use the headers and the sources.
// notice: the license text shown with the site's other notices.
export const nativeLibraries = [
  ...["image", "image_write", "image_resize"].map((name) => {
    const file = name === "image_resize" ? "stb_image_resize2" : "stb_" + name;
    const macro = "STB_" + name.toUpperCase();
    return {
      id: "stb_" + name,
      headers: () => ({
        [file + ".h"]: declarations(
          `stb/${file}.h`,
          macro + "_IMPLEMENTATION",
          macro + "_STATIC",
        ),
      }),
      objects: () => ({
        [file + ".c"]: implement([macro + "_IMPLEMENTATION"], file + ".h"),
      }),
      sources: [`stb/${file}.h`],
      notice: () => {
        const source = read(vendor(`stb/${file}.h`));
        return source.slice(source.lastIndexOf("ALTERNATIVE A"));
      },
    };
  }),
  {
    id: "sqlite",
    headers: () => ({ "sqlite3.h": read(vendor("sqlite/sqlite3.h")) }),
    objects: () => ({
      "sqlite.c": implement(
        [
          "SQLITE_THREADSAFE 0",
          "SQLITE_DEFAULT_MEMSTATUS 0",
          "SQLITE_ENABLE_FTS5",
          "SQLITE_ENABLE_MATH_FUNCTIONS",
          // A browser has neither shared memory nor loadable libraries.
          "SQLITE_OMIT_WAL",
          "SQLITE_OMIT_LOAD_EXTENSION",
        ],
        "sqlite3.c",
      ),
    }),
    sources: ["sqlite/sqlite3.c", "sqlite/sqlite3.h"],
    // Speed matters less than the size of the program and of its build.
    optimization: "s",
    notice: () => "SQLite is in the public domain: sqlite.org/copyright.html",
  },
  {
    id: "miniaudio",
    headers: () => ({
      "miniaudio.h":
        audioOptions +
        declarations("miniaudio/miniaudio.h", "MINIAUDIO_IMPLEMENTATION"),
    }),
    objects: () => ({
      "miniaudio.c":
        audioOptions + implement(["MINIAUDIO_IMPLEMENTATION"], "miniaudio.h"),
    }),
    sources: ["miniaudio/miniaudio.h"],
    notice: () => {
      const source = read(vendor("miniaudio/miniaudio.h"));
      return source.slice(source.lastIndexOf("ALTERNATIVE 1"));
    },
  },
  {
    id: "tinysoundfont",
    headers: () => ({
      "tsf.h": declarations(
        "tinysoundfont/tsf.h",
        "TSF_IMPLEMENTATION",
        "TSF_STATIC",
      ),
      "soundfont.h": read("src/headers/soundfont.h"),
    }),
    objects: () => ({
      "tsf.c": implement(["TSF_IMPLEMENTATION"], "tsf.h"),
      "soundfont.c": read("src/headers/soundfont.c"),
    }),
    sources: ["tinysoundfont/tsf.h"],
    notice: () => read(vendor("tinysoundfont/tsf.h")).split("*/")[0] + "*/",
  },
  {
    id: "tinymidiloader",
    headers: () => ({
      "tml.h": declarations(
        "tinysoundfont/tml.h",
        "TML_IMPLEMENTATION",
        "TML_STATIC",
      ),
    }),
    objects: () => ({ "tml.c": implement(["TML_IMPLEMENTATION"], "tml.h") }),
    sources: ["tinysoundfont/tml.h"],
    notice: () => read(vendor("tinysoundfont/tml.h")).split("*/")[0] + "*/",
  },
  {
    id: "kann",
    headers: () => ({
      "kann.h": read(vendor("kann/kann.h")),
      "kautodiff.h": read(vendor("kann/kautodiff.h")),
    }),
    objects: () => ({
      "kann.c": read(vendor("kann/kann.c")),
      "kautodiff.c": read(vendor("kann/kautodiff.c")),
    }),
    sources: ["kann/kann.h", "kann/kautodiff.h"],
    notice: () => read(vendor("kann/LICENSE.txt")),
  },
  {
    id: "kissfft",
    headers: () => ({
      "kiss_fft.h": read(vendor("kissfft/kiss_fft.h")),
      "kiss_fftr.h": read(vendor("kissfft/kiss_fftr.h")),
    }),
    objects: () => ({
      "kiss_fft.c": read(vendor("kissfft/kiss_fft.c")),
      "kiss_fftr.c": read(vendor("kissfft/kiss_fftr.c")),
    }),
    sources: [
      "kissfft/kiss_fft.h",
      "kissfft/kiss_fftr.h",
      "kissfft/_kiss_fft_guts.h",
      "kissfft/kiss_fft_log.h",
    ],
    notice: () =>
      read(vendor("kissfft/COPYING")) + read(vendor("kissfft/LICENSE.txt")),
  },
  {
    id: "microui",
    headers: () => ({
      "microui.h": read(vendor("microui/microui.h")),
      "microui_raylib.h": read("src/headers/microui_raylib.h"),
    }),
    objects: () => ({ "microui.c": read(vendor("microui/microui.c")) }),
    sources: ["microui/microui.h"],
    notice: () => read(vendor("microui/microui.c")).split("*/")[0] + "*/",
  },
  {
    id: "unity",
    headers: () => ({
      "unity.h": unityOptions + read(vendor("unity/unity.h")),
      "unity_internals.h":
        unityOptions + read(vendor("unity/unity_internals.h")),
    }),
    objects: () => ({
      "unity.c": unityOptions + read(vendor("unity/unity.c")),
    }),
    sources: ["unity/unity.h", "unity/unity_internals.h"],
    notice: () => read(vendor("unity/LICENSE.txt")),
  },
];

const fileName = (path) => path.slice(path.lastIndexOf("/") + 1);
const baseArgs = (library) => [
  "-fgnuc-version=4.2.1",
  "-std=gnu17",
  "-O" + (library.optimization ?? "2"),
  "-w",
  // The compiler package imitates SSE and AVX, but not exactly: it puts stripes
  // in pictures enlarged by stb_image_resize2. Without them, libraries use
  // plain C or WebAssembly's own SIMD.
  ..."SSE SSE2 SSE3 SSSE3 SSE4_1 SSE4_2 AVX AVX2"
    .split(" ")
    .map((name) => `-U__${name}__`),
  // Unused functions can then be left out of the finished program.
  "-fvisibility=hidden",
];

// Programs do not get warnings about code that is not theirs.
const forPrograms = (header) => "#pragma GCC system_header\n" + header;

// Everything the result depends on, so an unchanged library is built once.
function fingerprint(library) {
  const { version } = JSON.parse(
    read("node_modules/@live-codes/clang-wasm/package.json"),
  );
  const hash = createHash("sha256").update(
    JSON.stringify([
      version,
      forPrograms(""),
      baseArgs(library),
      library.headers(),
      library.objects(),
    ]),
  );
  for (const path of library.sources) hash.update(readFileSync(vendor(path)));
  return hash.digest("hex");
}

async function compile(library) {
  const toolchain = await createToolchain();
  try {
    const { runtime } = toolchain;
    const encoder = new TextEncoder();
    const files = {};
    for (const [name, content] of Object.entries(library.headers()))
      files[name] = encoder.encode(forPrograms(content));
    // The complete files replace the headers that only keep declarations.
    const workspaceFiles = Object.entries({
      ...library.headers(),
      ...Object.fromEntries(
        library.sources.map((path) => [fileName(path), read(vendor(path))]),
      ),
    }).map(([path, content]) => ({ path, content }));
    for (const [name, code] of Object.entries(library.objects())) {
      const object = name.replace(/\.c$/, ".o");
      const { error, raw } = await toolchain.captureCompilerOutput(() =>
        runtime.compile({
          language: "C",
          input: name,
          obj: object,
          code,
          workspaceFiles,
          compileArgs: ["-I.", ...baseArgs(library)],
        }),
      );
      if (error)
        throw Error(`${library.id} does not compile.\n${raw}`, {
          cause: error,
        });
      files[object] = runtime.memfs.getFileContents(object).slice();
    }
    // A fixed date gives identical builds identical checksums.
    return zipSync(files, { level: 9, mtime: "2000-01-01" });
  } finally {
    toolchain.dispose();
  }
}

if (!isMainThread && parentPort)
  parentPort.on("message", async (id) => {
    const library = nativeLibraries.find((entry) => entry.id === id);
    parentPort.postMessage(await compile(library));
  });

const cache = "node_modules/.cache/clover-libraries/";
async function built(library) {
  const cached = cache + fingerprint(library) + ".zip";
  try {
    return readFileSync(cached);
  } catch {
    console.log(`Compiling ${library.id}…`);
  }
  const worker = new Worker(new URL(import.meta.url));
  try {
    const zip = await new Promise((resolve, reject) => {
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.postMessage(library.id);
    });
    mkdirSync(cache, { recursive: true });
    writeFileSync(cached, zip);
    return zip;
  } finally {
    await worker.terminate();
  }
}

// Writes one ZIP per library into `folder` and returns their manifest.
export async function prepareLibraries(folder) {
  mkdirSync(folder + "lib", { recursive: true });
  const waiting = [...nativeLibraries];
  const manifest = {};
  // Each compiler needs about 500 MB, so do not start one per processor.
  const lanes = Math.min(4, availableParallelism());
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      for (let library; (library = waiting.shift());) {
        const zip = await built(library);
        const file = `lib/${library.id}.zip`;
        writeFileSync(folder + file, zip);
        manifest[library.id] = {
          file,
          headers: Object.keys(library.headers()),
          bytes: zip.length,
          hash: createHash("sha256").update(zip).digest("hex"),
        };
      }
    }),
  );
  return Object.fromEntries(
    nativeLibraries.map(({ id }) => [id, manifest[id]]),
  );
}
