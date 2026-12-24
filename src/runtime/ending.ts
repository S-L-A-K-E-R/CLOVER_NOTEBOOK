// Ends a program from one of the functions that the page gives it, for exit() and
// for errors such as too much output. An ordinary JavaScript error passes through
// C++ like an exception of its own: destructors run, and a noexcept function
// calls terminate. WebAssembly cannot catch a trap, so this ends with one and
// keeps the reason.

// (module (func (export "") unreachable))
const trapping = Uint8Array.of(
  ...[0, 97, 115, 109, 1, 0, 0, 0], // \0asm, version 1
  ...[1, 4, 1, 96, 0, 0], // a type without parameters and results
  ...[3, 2, 1, 0], // one function of that type
  ...[7, 4, 1, 0, 0, 0], // exported without a name
  ...[10, 5, 1, 3, 0, 0, 11], // unreachable
);

export function endings() {
  let trap: (() => never) | undefined;
  let reason: { error: unknown } | undefined;
  const guard = <Value>(value: Value): Value => {
    if (typeof value !== "function") return value;
    return ((...args: unknown[]) => {
      try {
        return value(...args);
      } catch (error) {
        reason ??= { error };
        trap ??= new WebAssembly.Instance(new WebAssembly.Module(trapping))
          .exports[""] as () => never;
        return trap();
      }
    }) as Value;
  };
  return {
    guard: <Functions extends object>(functions: Functions) =>
      Object.fromEntries(
        Object.entries(functions).map(([name, value]) => [name, guard(value)]),
      ) as Functions,
    /** What ended the program, when it stopped with `error`. */
    reason: (error: unknown) => (reason ? reason.error : error),
  };
}
