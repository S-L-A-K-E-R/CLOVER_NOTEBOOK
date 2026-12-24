// How C++ is built. The compiler package has a C++ library without exceptions,
// so C++ programs use a complete one of their own: headers and libraries, of C
// too, because parts of two versions do not fit together. It is only downloaded
// for C++. scripts/cpp-sysroot.mjs makes it and uses the same settings.
import { gunzipSync, unzipSync } from "fflate";

// Where the files are in the compiler's file system.
export const cppRoot = "cpp";
export const cppSupport = cppRoot + "/lib/clover.o";

export type CppManifest = { file: string; bytes: number; hash: string };

type Files = {
  addDirectory: (path: string) => void;
  addFile: (path: string, bytes: Uint8Array) => void;
};
export function mountCpp(files: Files, archive: Uint8Array) {
  const folders = new Set<string>();
  const addFolder = (path: string) => {
    if (!path || folders.has(path)) return;
    addFolder(path.slice(0, Math.max(0, path.lastIndexOf("/"))));
    folders.add(path);
    files.addDirectory(path);
  };
  for (const [name, bytes] of Object.entries(unzipSync(gunzipSync(archive)))) {
    const path = cppRoot + "/" + name;
    addFolder(path.slice(0, path.lastIndexOf("/")));
    files.addFile(path, bytes);
  }
}

// For every file of a C++ program, those in C too: an exception can pass through
// their functions, and setjmp works the same way as exceptions do.
const unwinding = [
  "-exception-model=wasm",
  "-mllvm",
  "-wasm-enable-eh",
  // Today's browsers have the final version of WebAssembly exceptions.
  "-mllvm",
  "-wasm-use-legacy-eh=false",
  "-mllvm",
  "-wasm-enable-sjlj",
  ...["exception-handling", "multivalue", "reference-types"].flatMap(
    (feature) => ["-target-feature", "+" + feature],
  ),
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
  "/include/c++/v1": `/${cppRoot}/include/c++/v1`,
  "/include/wasm32-wasi/c++/v1": `/${cppRoot}/include/none`,
  "/include/wasm32-wasi": `/${cppRoot}/include`,
  "lib/wasm32-wasi/crt1.o": cppRoot + "/lib/crt1.o",
  "-Llib/wasm32-wasi": `-L${cppRoot}/lib`,
};
const libraries = [
  "c-printscan-long-double",
  "c++experimental",
  "c++",
  "c++abi",
  "unwind",
  "setjmp",
  "wasi-emulated-signal",
  "wasi-emulated-process-clocks",
  "c",
].map((name) => "-l" + name);

// Turns what the compiler package runs for its own library into the same for
// ours. `args` starts with the tool's name.
export function cppToolArguments(args: string[]) {
  const here = args.map((arg) => moved[arg] ?? arg);
  if (args[0] === "clang") {
    const cpp = args[args.lastIndexOf("-x") + 1] === "c++";
    return [
      ...here,
      ...unwinding,
      ...definitions,
      ...(cpp ? cppOnly : []),
      ...(cpp && args.findLast((arg) => /^-O.$/.test(arg)) === "-O0"
        ? [checked]
        : []),
    ];
  }
  if (args[0] === "wasm-ld")
    return [
      ...here
        .filter((arg) => !/^-l(c\+\+|c\+\+abi|m)$|\/noeh$/.test(arg))
        .flatMap((arg) => (arg === "-lc" ? [cppSupport, ...libraries] : [arg])),
      // Catches what main lets through, see scripts/cpp-support.cpp.
      "--wrap=__main_void",
      "--wrap=_ZNSt3__210filesystem11__canonicalERKNS0_4pathEPNS_10error_codeE",
    ];
  return args;
}
