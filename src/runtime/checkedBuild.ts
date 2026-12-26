// Runs with checks: Clang adds a question before every use of memory and to every
// calculation that can go wrong, and scripts/memory-checks.c answers. This is
// how both are compiled and linked together.

export const checksObject = "lib/checks.o";

// Where scripts/memory-checks.c expects them.
const stackSize = 0x400000;
const shadowStart = 0x410000;
const shadowSize = 0x1800000;
// The map of memory covers eight times its own size.
export const checkedMemory = shadowSize * 8;

// Without "alignment", which finds addresses that some processors can't use.
// WebAssembly and today's computers can, and microui.h relies on it.
const calculations = [
  "array-bounds",
  "bool",
  "builtin",
  "enum",
  "float-cast-overflow",
  "integer-divide-by-zero",
  "nonnull-attribute",
  "null",
  "pointer-overflow",
  "return",
  "returns-nonnull-attribute",
  "shift-base",
  "shift-exponent",
  "signed-integer-overflow",
  "unreachable",
  "vla-bound",
];

/** Options of Clang, after those of the program. */
export const checkedCompile = [
  // An optimized program no longer does what is written, also no mistakes.
  "-O0",
  "-fsanitize=address," + calculations.join(),
  "-fsanitize-address-use-after-scope",
  ...[
    "-asan-mapping-offset=" + shadowStart,
    "-asan-use-after-return=never",
    // The linker removes what is not used, which must not be checked either.
    "-asan-globals-live-support=1",
  ].flatMap((option) => ["-mllvm", option]),
  // Which line each instruction is from, see debugLines.ts.
  "-debug-info-kind=line-tables-only",
  "-dwarf-version=4",
];

const replaced = [
  "malloc",
  "free",
  "calloc",
  "realloc",
  "aligned_alloc",
  "posix_memalign",
  "malloc_usable_size",
  "memcpy",
  "memmove",
  "memset",
  "strlen",
  "strcpy",
  "strcat",
  "strncpy",
  "strncat",
  "strcmp",
  "strncmp",
  "vfscanf",
  "vsnprintf",
  "fgets",
  "fread",
];
// What the replacements still call. The linker overlooks that, see
// modernToolchain.ts.
const original = [
  "malloc",
  "free",
  "memcpy",
  "memmove",
  "memset",
  "strlen",
  "vfscanf",
  "vsnprintf",
  "fgets",
  "fread",
];
/** Options of the linker. */
export const checkedLink = [
  ...original.map((name) => "--undefined=" + name),
  ...replaced.map((name) => "--wrap=" + name),
  // Functions with checks need several times as much.
  ...["-z", "stack-size=" + stackSize],
  "--stack-first",
  "--global-base=" + (shadowStart + shadowSize),
  "--export-if-defined=clover_find_leaks",
  "--export-if-defined=__stack_pointer",
];
