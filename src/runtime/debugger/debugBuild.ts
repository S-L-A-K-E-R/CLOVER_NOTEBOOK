// How programs for the debugger are compiled and linked.
export const debuggerObject = "lib/debugger.o";

/** Options of Clang, after those of the program. */
export const debugCompile = [
  // Each variable has a place in memory, and each line does what it says.
  "-O0",
  // Also what a type looks like that the program only uses.
  "-debug-info-kind=standalone",
  "-dwarf-version=4",
  // clover_debug_line can use the stack at any time, see scripts/debugger.c.
  "-disable-red-zone",
];
/** Options of the linker. */
export const debugLink = ["--export-if-defined=__stack_pointer"];
