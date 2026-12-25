// Which functions of a program are active, for <stacktrace> of C++. Browsers
// tell it only as the text of an error, each in its own way:
//   at area(int) (wasm://wasm/1a2b3c4d:wasm-function[42]:0x1f3)    Chrome, Edge
//   area(int)@http://site/worker.js:wasm-function[42]:0x1f3        Firefox
//   <?>.wasm-function[area(int)]@[wasm code]                       Safari
export type StackFrame = { name: string; address?: number };

/** The functions of the program in the text of an error, the innermost first. */
export function programFrames(stack: string): StackFrame[] {
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const place = /wasm-function\[(\d+)\](?::0x([0-9a-f]+))?/.exec(line);
    const named = /wasm-function\[(.+)\]@/.exec(line);
    if (!place && !named) continue;
    let name = "";
    if (place) {
      const before = line.slice(0, place.index);
      const chrome = /^\s*at (?:async )?(.+) \(\S*$/.exec(before);
      name = chrome
        ? chrome[1]
        : /^\s*at /.test(before)
          ? ""
          : before.slice(0, Math.max(0, before.lastIndexOf("@")));
      // Both can start with the name of the program.
      name = name.replace(/^[\w$-]+\.wasm\./, "") || `function ${place[1]}`;
    } else name = named![1];
    // What starts the program is not part of it.
    if (/^(_start|__main_void|__wrap___main_void)$/.test(name)) break;
    if (/^__(original_)?main(_argc_argv)?$/.test(name)) name = "main";
    frames.push({
      name,
      ...(place?.[2] && { address: parseInt(place[2], 16) }),
    });
  }
  return frames;
}

/** Gives each place in the program a number that stays the same. */
export function stackTraces(limit = 256) {
  const names = new Map<number, string>();
  const numbers = new Map<string, number>();
  let last = 0;
  return {
    frames(): number[] {
      // Chrome reads this before it notes the functions, and stops at 10.
      const errors = Error as { stackTraceLimit?: number };
      const usual = errors.stackTraceLimit;
      errors.stackTraceLimit = limit + 10;
      const stack = new Error().stack ?? "";
      errors.stackTraceLimit = usual;
      return programFrames(stack)
        .slice(0, limit)
        .map(({ name, address }) => {
          const key = `${address} ${name}`;
          let number = numbers.get(key);
          if (number === undefined) {
            // Where there is no address, numbers that can't be one.
            number =
              address && !names.has(address) ? address : 2 ** 31 + ++last;
            numbers.set(key, number);
            names.set(number, name);
          }
          return number;
        });
    },
    name: (number: number) => names.get(number >>> 0) ?? "",
  };
}
