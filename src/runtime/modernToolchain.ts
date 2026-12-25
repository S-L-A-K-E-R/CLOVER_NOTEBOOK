// How C++ and C23 are built. The compiler package has an old C library, which
// lacks what C23 added, and a C++ library without exceptions. So these programs
// use newer ones: headers and libraries, of C too, because parts of two versions
// do not fit together. They are only downloaded for such programs.
// scripts/modern-sysroot.mjs makes them and uses the same settings.
import { gunzipSync, unzipSync } from "fflate";

// Where the files are in the compiler's file system.
export const modernRoot = "modern";
export const cppSupport = modernRoot + "/lib/clover.o";
export const threads = modernRoot + "/lib/threads.o";
// A program gets it only if it uses time zones.
export const timeZones = modernRoot + "/lib/libtimezones.a";
// What the C library still lacks of C23, from the c23-compat package, and
// temporary files, from scripts/temporary-files.c.
export const c23Headers = modernRoot + "/c23";
export const c23Library = modernRoot + "/lib/libc23.a";

type Archive = { file: string; bytes: number; hash: string };
// C++ needs both, C23 only the first.
export type ModernManifest = { c: Archive; cpp: Archive };

type Files = {
  addDirectory: (path: string) => void;
  addFile: (path: string, bytes: Uint8Array) => void;
};
// The folders that a compiler already has. The two archives share some.
const known = new WeakMap<Files, Set<string>>();
export function mountModern(files: Files, archive: Uint8Array) {
  const folders = known.get(files) ?? new Set<string>();
  known.set(files, folders);
  const addFolder = (path: string) => {
    if (!path || folders.has(path)) return;
    addFolder(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    folders.add(path);
    files.addDirectory(path);
  };
  for (const [name, bytes] of Object.entries(unzipSync(gunzipSync(archive)))) {
    const path = modernRoot + "/" + name;
    addFolder(path.slice(0, path.lastIndexOf("/")));
    files.addFile(path, bytes);
  }
}

// For every file, those in C too: an exception can pass through their functions,
// and setjmp works the same way as exceptions do.
const unwinding = [
  "-exception-model=wasm",
  "-mllvm",
  "-wasm-enable-eh",
  // Today's browsers have the final version of WebAssembly exceptions.
  "-mllvm",
  "-wasm-use-legacy-eh=false",
  "-mllvm",
  "-wasm-enable-sjlj",
  ...[
    "exception-handling",
    "multivalue",
    "reference-types",
    // Without these two, all threads would share their thread_local variables.
    "atomics",
    "bulk-memory",
  ].flatMap((feature) => ["-target-feature", "+" + feature]),
];
const definitions = [
  // The library asks for these, and then offers signal() and clock().
  "-D_WASI_EMULATED_SIGNAL",
  "-D_WASI_EMULATED_PROCESS_CLOCKS",
];
const cppOnly = [
  "-fexceptions",
  "-fcxx-exceptions",
  // Offers what the C++ library has not finished, such as parallel algorithms.
  "-D_LIBCPP_ENABLE_EXPERIMENTAL",
];
// Without optimization, a mistake such as v[9] in a vector of 3 stops the
// program with a message, like an iterator that is not valid.
const checked = "-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_EXTENSIVE";

const moved: Record<string, string> = {
  "/include/c++/v1": `/${modernRoot}/include/c++/v1`,
  "/include/wasm32-wasi/c++/v1": `/${modernRoot}/include/none`,
  "/include/wasm32-wasi": `/${modernRoot}/include`,
  "lib/wasm32-wasi/crt1.o": modernRoot + "/lib/crt1.o",
  "-Llib/wasm32-wasi": `-L${modernRoot}/lib`,
};
const libraries = (cpp: boolean) =>
  [
    "c-printscan-long-double",
    ...(cpp ? ["c++experimental", "c++", "c++abi", "unwind"] : []),
    "setjmp",
    "wasi-emulated-signal",
    "wasi-emulated-process-clocks",
    "c",
  ].map((name) => "-l" + name);

const forThreads = [
  // Lets other threads go on meanwhile, see scripts/threads.cpp.
  ...[
    "clock_nanosleep",
    "clock_gettime",
    "pthread_mutex_trylock",
    "pthread_mutex_unlock",
    "__timedwait",
    "__timedwait_cp",
    // The linker overlooks what only our function needs, unless it is asked for.
  ].flatMap((name) => ["--undefined=" + name, "--wrap=" + name]),
  // What a thread takes up again when it goes on, see threads.ts.
  "--export-if-defined=__stack_pointer",
  "--export-if-defined=__tls_base",
];

// Catches what main lets through, see scripts/cpp-support.cpp.
const wrapped = [
  "--wrap=__main_void",
  "--wrap=_ZNSt3__210filesystem11__canonicalERKNS0_4pathEPNS_10error_codeE",
];

// Turns what the compiler package runs for its own library into the same for
// ours. `args` starts with the tool's name. `cppProgram` tells whether a file of
// the program is C++.
export function modernToolArguments(args: string[], cppProgram: boolean) {
  const here = args.map((arg) => moved[arg] ?? arg);
  if (args[0] === "clang") {
    const cpp = args[args.lastIndexOf("-x") + 1] === "c++";
    return [
      ...here,
      ...unwinding,
      ...definitions,
      ...(cpp ? cppOnly : []),
      ...(!cpp &&
      /23$/.test(args.findLast((arg) => arg.startsWith("-std=")) ?? "")
        ? ["-isystem", c23Headers]
        : []),
      ...(cpp && args.findLast((arg) => /^-O.$/.test(arg)) === "-O0"
        ? [checked]
        : []),
    ];
  }
  if (args[0] === "wasm-ld")
    return [
      ...here
        .filter((arg) => !/^-l(c\+\+|c\+\+abi|m)$|\/noeh$/.test(arg))
        .flatMap((arg) =>
          arg === "-lc"
            ? [
                c23Library,
                ...(cppProgram ? [cppSupport, timeZones] : []),
                threads,
                ...libraries(cppProgram),
              ]
            : [arg],
        ),
      ...forThreads,
      ...(cppProgram ? wrapped : []),
    ];
  return args;
}
