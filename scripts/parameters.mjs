// Extract signatures at build time with the same pinned Clang and headers
// as Run. Parameter help stays local and does not start the compiler.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import "./cpp-names.mjs";
import { createToolchain } from "@live-codes/clang-wasm/toolchain";
import { libraryFile, prepareSources } from "./libraries.mjs";
import { nativeLibraries } from "./native-libraries.mjs";

const standard =
  "assert complex ctype errno fenv float inttypes iso646 limits locale math stdalign stdarg stdatomic stdbool stddef stdint stdio stdlib stdnoreturn string tgmath time uchar wchar wctype"
    .split(" ")
    .map((name) => name + ".h");
await prepareSources();
const workspaceFiles = [
  ...readdirSync("src/headers")
    .filter((name) => name.endsWith(".h"))
    .map((name) => "src/headers/" + name),
  ...[
    "clover/picture/picture.h",
    "clover/plot/plot.h",
    "clover/sound/sound.h",
    "clover/stats/stats.h",
    "cjson/cJSON.h",
    "raymath/raymath.h",
    "stb/stb_ds.h",
  ].map(libraryFile),
].map((path) => {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return {
    path: name === "SDL.h" ? "SDL3/SDL.h" : name,
    content: readFileSync(path, "utf8"),
  };
});
for (const { headers } of nativeLibraries)
  for (const [path, content] of Object.entries(headers())) {
    if (!workspaceFiles.some((file) => file.path === path))
      workspaceFiles.push({ path, content });
  }
const includes = standard.concat(workspaceFiles.map((f) => f.path));
const code =
  includes.map((name) => `#include <${name}>`).join("\n") +
  "\nvoid __clover_query(void){\n\n}";
const toolchain = await createToolchain();
let output;
try {
  const { runtime } = toolchain;
  // The host exposes object compilation. A completion cursor needs the
  // syntax-only cc1 action instead. This toolchain is local to this script.
  const run = runtime.run.bind(runtime);
  runtime.run = (...args) =>
    run(...args.map((a) => (a === "-emit-obj" ? "-fsyntax-only" : a)));
  const { raw, error } = await toolchain.captureCompilerOutput(() =>
    runtime.compile({
      language: "C",
      input: "headers.c",
      code,
      obj: "headers.o",
      workspaceFiles,
      compileArgs: [
        "-fgnuc-version=4.2.1",
        "-DCLOVER_NOTEBOOK",
        "-std=gnu17",
        "-I.",
        "-DRAYMATH_STATIC_INLINE",
        "-code-completion-macros",
        `-code-completion-at=headers.c:${includes.length + 2}:1`,
      ],
    }),
  );
  if (error) throw Error(raw, { cause: error });
  output = raw;
} finally {
  toolchain.dispose();
}

// libc may omit names in its declarations. Keep the compiler's types and
// provide familiar roles for those parameters. Do not invent variadic names.
const roles = new Map();
for (const [functions, names] of [
  ["fopen", "path mode"],
  ["freopen", "path mode stream"],
  [
    "fclose fflush feof ferror clearerr fgetc getc getwc fgetwc rewind ftell",
    "stream",
  ],
  ["fread fwrite", "buffer size count stream"],
  ["fseek", "stream offset origin"],
  ["fgetpos fsetpos", "stream position"],
  ["fgets fgetws", "buffer size stream"],
  ["fputs fputws", "text stream"],
  ["puts", "text"],
  ["putc fputc putwc fputwc ungetc ungetwc", "ch stream"],
  ["setbuf", "stream buffer"],
  ["setvbuf", "stream buffer mode size"],
  [
    "printf scanf wprintf wscanf vprintf vscanf vwprintf vwscanf",
    "format args",
  ],
  [
    "fprintf fscanf fwprintf fwscanf vfprintf vfscanf vfwprintf vfwscanf",
    "stream format args",
  ],
  ["sscanf swscanf vsscanf vswscanf", "input format args"],
  ["sprintf vsprintf", "buffer format args"],
  ["snprintf swprintf vsnprintf vswprintf", "buffer size format args"],
  ["perror", "prefix"],
  ["remove", "path"],
  ["rename", "oldPath newPath"],
  ["atoi atol atoll atof strlen wcslen strdup", "text"],
  ["strerror", "error"],
  ["strtod strtof strtold wcstod wcstof wcstold", "text end"],
  [
    "strtol strtoll strtoul strtoull strtoimax strtoumax wcstol wcstoll wcstoul wcstoull wcstoimax wcstoumax",
    "text end base",
  ],
  ["strcmp strcoll wcscmp wcscoll", "left right"],
  ["strncmp wcsncmp memcmp wmemcmp", "left right count"],
  ["strchr strrchr wcschr wcsrchr", "text ch"],
  ["strstr wcsstr", "text needle"],
  ["strspn strcspn strpbrk wcsspn wcscspn wcspbrk", "text chars"],
  ["strtok wcstok strtok_r", "text delimiters state"],
  ["strcpy strcat wcscpy wcscat", "dest src"],
  [
    "strncpy strncat wcsncpy wcsncat wmemcpy wmemmove strxfrm wcsxfrm",
    "dest src count",
  ],
  ["memchr wmemchr", "source value count"],
  ["wmemset", "dest value count"],
  ["abs labs llabs imaxabs", "value"],
  ["getline", "line capacity stream"],
  ["getdelim", "line capacity delimiter stream"],
  ["asprintf", "dest format"],
  ["dprintf", "fd format"],
  ["fdopen", "fd mode"],
  ["gmtime_r localtime_r ctime_r", "timer result"],
  ["asctime_r", "time result"],
  ["fseeko", "stream offset origin"],
  ["ftello fileno", "stream"],
  ["fwide", "stream mode"],
  ["btowc wctob", "ch"],
  ["wctrans wctype", "property"],
  ["towctrans", "ch transform"],
  ["iswctype", "ch property"],
  ["mbtowc mbrtowc mbrtoc16 mbrtoc32", "dest src count state"],
  ["mbstowcs wcstombs mbsrtowcs wcsrtombs", "dest src count state"],
  ["mblen mbrlen", "text count state"],
  ["wctomb wcrtomb c16rtomb c32rtomb", "dest ch state"],
  ["mbsinit", "state"],
  ["feclearexcept feraiseexcept fetestexcept", "exceptions"],
  ["fegetenv fesetenv feholdexcept feupdateenv", "environment"],
  ["fegetexceptflag fesetexceptflag", "flags exceptions"],
  ["fesetround", "rounding"],
  ["malloc", "size"],
  ["realloc", "ptr size"],
  ["calloc", "count size"],
  ["aligned_alloc", "alignment size"],
  ["qsort", "base count size compare"],
  ["bsearch", "key base count size compare"],
  ["srand", "seed"],
  ["exit _Exit quick_exit", "status"],
  ["atexit at_quick_exit", "callback"],
  ["getenv", "name"],
  ["system", "command"],
  ["div ldiv lldiv imaxdiv", "numerator denominator"],
  ["pow cpow", "base exponent"],
  ["atan2", "y x"],
  ["frexp", "value exponent"],
  ["ldexp scalbn scalbln", "value exponent"],
  ["modf", "value integral"],
  ["remquo", "x y quotient"],
  ["nan", "tag"],
  ["time", "result"],
  ["localtime gmtime ctime", "timer"],
  ["difftime", "end start"],
  ["mktime asctime", "time"],
  ["strftime wcsftime", "buffer size format time"],
  ["timespec_get", "time base"],
  ["setlocale", "category locale"],
  ["DrawText", "text x y fontSize color"],
  ["DrawRectangle", "x y width height color"],
  ["DrawCircle", "x y radius color"],
  ["DrawLine", "x1 y1 x2 y2 color"],
  ["ClearBackground", "color"],
  ["stbds_arrput stbds_arrpush", "array value"],
  ["stbds_arrlen stbds_arrfree", "array"],
])
  for (const name of functions.split(" ")) roles.set(name, names.split(" "));

const normalize = (s) =>
  s
    .replace(/\s+_(?:Nonnull|Nullable|Null_unspecified)\b/g, "")
    .replace(/\b__size_t\b/g, "size_t")
    .replace(/\b__isoc_va_list\b/g, "va_list")
    .replace(/\s+/g, " ")
    .trim();
const table = new Map();
for (const row of output.split("\n")) {
  const match =
    /^COMPLETION: ([A-Za-z_]\w*) : (?:\[#(.+?)#\])?\1\((.*)\)$/.exec(row);
  if (!match) continue;
  const [, name, ret, params] = match;
  if (
    name.startsWith("__") ||
    name.startsWith("cl_") ||
    // Internals behind Unity's TEST_ macros
    /^unity/i.test(name) ||
    (table.has(name) && !ret)
  )
    continue;
  const args = [...params.matchAll(/<#(.*?)#>/g)].flatMap(([, arg]) =>
    normalize(arg).split(/, (?=\.\.\.$)/),
  );
  const names =
    roles.get(name) ?? roles.get(name.replace(/(_unlocked|[fl])$/, ""));
  const slots = args.map((type, i) => {
    if (type === "...") return ["...", ""];
    const declared =
      type.match(/\(\*(\w+)\)/)?.[1] ??
      type.match(/(?:^|[\s*])([a-zA-Z_]\w*)(?:\[.*\])?$/)?.[1];
    const named =
      declared &&
      !/^(?:char|short|long|unsigned|signed|int|void|bool|double|float|restrict|const|volatile|_Complex|\w+_t|FILE)$/.test(
        declared,
      );
    const role =
      names?.[i] ??
      (named
        ? declared
        : /^(?:_Complex )?(?:long )?(?:double|float)$/.test(type)
          ? ["x", "y", "z"][i]
          : /^(?:is|to)w?[a-z]+$/.test(name)
            ? "ch"
            : undefined);
    let shown = type;
    if (role && role !== declared) {
      if (named)
        shown = type.replace(
          new RegExp("\\b" + declared + "\\b(?=\\s*(?:\\[|$))"),
          role,
        );
      else if (type.includes("(*)"))
        shown = type.replace("(*)", "(*" + role + ")");
      else shown = type + (type.endsWith("*") ? "" : " ") + role;
    }
    return [shown, role ?? ""];
  });
  table.set(name, [ret ? normalize(ret) : "", slots]);
}
// stb_ds exports short aliases as object-like macros.
for (const { content } of workspaceFiles)
  for (const [, alias, target] of content.matchAll(
    /^#define\s+(\w+)\s+(stbds_\w+)\s*$/gm,
  ))
    if (table.has(target)) table.set(alias, table.get(target));
for (const fn of [
  "printf",
  "realloc",
  "qsort",
  "pow",
  "plot",
  "DrawRectangle",
  "cJSON_Parse",
  "Vector2Normalize",
  "sqlite3_open",
  "TEST_ASSERT_EQUAL_INT",
])
  if (!table.has(fn)) throw Error("Missing Clang signature for " + fn);
writeFileSync(
  "src/editor/parameters.generated.json",
  JSON.stringify(Object.fromEntries(table)),
);
console.log(`Prepared ${table.size} offline C signatures`);
