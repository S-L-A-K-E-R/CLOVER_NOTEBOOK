import { t } from "../i18n/translate.ts";
import { plainName } from "../cppNames.ts";
import { debugLines, type CodeLine } from "./debugLines.ts";
import { programFrames } from "./stackTrace.ts";
import type { Problem } from "../notebook.ts";

// Explains what a run with checks found. scripts/memory-checks.c calls these
// functions of the page and uses the same numbers.

/** A mistake in the program, which ended it. */
export class ProgramMistake extends Error {
  problems: Problem[];
  constructor(message: string, problems: Problem[]) {
    super(message);
    this.problems = problems;
  }
}

type Place = CodeLine & { name: string };

const reasons = {
  stack: [0xf1, 0xf2, 0xf3, 0xca, 0xcb],
  afterScope: 0xf8,
  global: 0xf9,
  heap: 0xfa,
  container: 0xfc,
  freed: 0xfd,
  nullPointer: 0x100,
  freedTwice: 0x101,
  notAllocated: 0x102,
  overlapping: 0x103,
};

// Places in memory where Clang's descriptions of a mistake are read.
function memoryReader(memory: () => ArrayBuffer) {
  const view = () => new DataView(memory());
  const text = (at: number) => {
    const bytes = new Uint8Array(memory(), at);
    const end = Math.min(bytes.indexOf(0) >>> 0, 1000);
    return new TextDecoder().decode(bytes.subarray(0, end));
  };
  const word = (at: number) => view().getUint32(at, true);
  // Like 'int', with its size and whether it has a sign.
  const type = (at: number) => {
    const kind = view().getUint16(at, true);
    const info = view().getUint16(at + 2, true);
    return {
      name: text(at + 4)
        .replace(/^'|'$/g, "")
        .replace(/' \(aka '.*$/, ""),
      float: kind === 1,
      signed: !!(info & 1),
      bits: kind === 1 ? info : 2 ** (info >> 1),
    };
  };
  // Numbers of up to 32 bits come as they are, others as their address.
  const value = (of: ReturnType<typeof type>, given: number) => {
    if (of.float) {
      if (of.bits === 32) {
        const single = new DataView(new ArrayBuffer(4));
        single.setUint32(0, given);
        return String(single.getFloat32(0));
      }
      return of.bits === 64 ? String(view().getFloat64(given, true)) : "";
    }
    if (of.bits <= 32) {
      const shift = 32 - of.bits;
      return String(of.signed ? (given << shift) >> shift : given >>> 0);
    }
    const low = view().getBigUint64(given, true);
    const whole =
      of.bits > 64 ? (view().getBigUint64(given + 8, true) << 64n) | low : low;
    return String(of.signed ? BigInt.asIntN(of.bits, whole) : whole);
  };
  return { view, text, word, type, value };
}

export type Checks = ReturnType<typeof checks>;
export function checks(
  program: Uint8Array,
  memory: () => ArrayBuffer,
  /** Whether the user can see and change this file. */
  isOwn: (file: string) => boolean,
) {
  const read = memoryReader(memory);
  let find: ReturnType<typeof debugLines> | undefined;
  const lineAt = (address: number) => (find ??= debugLines(program))(address);

  function placesOf(stack: string): Place[] {
    return programFrames(stack).flatMap(({ name, address }) => {
      const place = address === undefined ? undefined : lineAt(address);
      return place && isOwn(place.file)
        ? [{ ...place, name: plainName(name) }]
        : [];
    });
  }
  const here = () => {
    // Chrome notes only 10 functions unless asked for more.
    const errors = Error as { stackTraceLimit?: number };
    const usual = errors.stackTraceLimit;
    errors.stackTraceLimit = 60;
    const stack = new Error().stack ?? "";
    errors.stackTraceLimit = usual;
    return placesOf(stack);
  };

  // Where blocks were allocated and freed. An error keeps the functions that
  // were running, and browsers only write them down once somebody asks.
  const remembered = 100_000;
  const taken = new Map<number, Error>();
  const freed = new Map<number, Error>();
  // That takes a hundredth of a millisecond, which adds up. A program that asks
  // for memory all the time only has some of its blocks remembered.
  let spent = 0;
  const skips = (number: number) => spent > 1000 && number % 32 > 0;
  const remember = (blocks: Map<number, Error>, number: number) => {
    const start = performance.now();
    const errors = Error as { stackTraceLimit?: number };
    const usual = errors.stackTraceLimit;
    errors.stackTraceLimit = 12;
    blocks.set(number, new Error());
    errors.stackTraceLimit = usual;
    if (blocks.size > remembered)
      blocks.delete(blocks.keys().next().value as number);
    spent += performance.now() - start;
  };

  const at = ({ file, line, column }: CodeLine) => ({
    file,
    line,
    col: column || 1,
  });
  const note = (
    blocks: Map<number, Error>,
    number: number,
    message: string,
  ): Problem[] => {
    const [place] = placesOf(blocks.get(number)?.stack ?? "");
    return place ? [{ ...at(place), severity: "note", message }] : [];
  };

  function mistake(message: string, notes: Problem[] = [], known?: CodeLine) {
    const places = here();
    const first = known && isOwn(known.file) ? known : places[0];
    // The way to it, unless it is in main itself.
    const callers = places.slice(1).map((place): Problem => ({
      ...at(place),
      severity: "note",
      message: t("Called from {name}", { name: `${place.name}()` }),
    }));
    return new ProgramMistake(
      message,
      first
        ? [{ ...at(first), severity: "error", message }, ...notes, ...callers]
        : [],
    );
  }

  // Clang describes the variables of a function at the start of its frame, such
  // as "2 32 12 6 list:4 64 4 3 i:5": how many, then for each the distance, the
  // length, the length of the name and the name with its line.
  function variableNear(address: number) {
    const lowest = Math.max(0, address - 0x400000);
    for (let start = address & ~31; start >= lowest; start -= 32) {
      if (read.word(start) !== 0x41b58ab3) continue;
      let rest = read.text(read.word(start + 4));
      const number = () => {
        const [whole, digits] = /^(\d+) ?/.exec(rest) ?? ["", "0"];
        rest = rest.slice(whole.length);
        return Number(digits);
      };
      let best: { name: string; start: number; length: number } | undefined;
      let nearest = Infinity;
      for (let left = number(); left; left--) {
        const place = start + number();
        const length = number();
        const size = number();
        const name = rest.slice(0, size).replace(/:\d+$/, "");
        rest = rest.slice(size + 1);
        const away =
          address < place ? place - address : address - place - length;
        if (away < nearest) best = { name, start: place, length };
        nearest = Math.min(away, nearest);
      }
      return best;
    }
  }

  function memoryMistake(
    reason: number,
    address: number,
    _size: number,
    writes: number,
    block: number,
    length: number,
    number: number,
    name: number,
  ): never {
    const allocated = () =>
      note(taken, number, t("The memory was allocated here."));
    const released = () => note(freed, number, t("The memory was freed here."));
    const range = (start: number, length: number) => ({
      byte: address - start,
      last: length - 1,
    });
    const variable = (name: string, start: number, length: number) => {
      const values = { name, ...range(start, length) };
      return mistake(
        writes
          ? t(
              "Wrote to byte {byte} of {name}, which has bytes 0 to {last}.",
              values,
            )
          : t(
              "Read byte {byte} of {name}, which has bytes 0 to {last}.",
              values,
            ),
      );
    };
    if (reason === reasons.heap && block)
      throw mistake(
        writes
          ? t(
              "Wrote to byte {byte} of allocated memory, which has bytes 0 to {last}.",
              range(block, length),
            )
          : t(
              "Read byte {byte} of allocated memory, which has bytes 0 to {last}.",
              range(block, length),
            ),
        note(taken, number, t("The memory was allocated here.")),
      );
    if (reason === reasons.freed)
      throw mistake(
        writes
          ? t("Wrote to memory that was already freed.")
          : t("Read memory that was already freed."),
        [...released(), ...allocated()],
      );
    if (reason === reasons.freedTwice)
      throw mistake(t("Freed the same memory twice."), [
        ...released(),
        ...allocated(),
      ]);
    if (reason === reasons.notAllocated)
      throw mistake(
        t(
          "Only the address that malloc, calloc or realloc returned can be freed or resized. This is another one.",
        ),
      );
    if (reason === reasons.global && name)
      throw variable(
        // C++ writes a name as the linker needs it.
        plainName(read.text(name)),
        block,
        length,
      );
    if (reasons.stack.includes(reason)) {
      const near = variableNear(address);
      if (near) throw variable(near.name, near.start, near.length);
      throw mistake(
        writes
          ? t("Wrote outside of a variable.")
          : t("Read outside of a variable."),
      );
    }
    if (reason === reasons.afterScope) {
      const name = variableNear(address)?.name;
      throw mistake(
        name
          ? t("Used {name} after the end of the block that it belongs to.", {
              name,
            })
          : t("Used a variable after the end of the block that it belongs to."),
      );
    }
    if (reason === reasons.container)
      throw mistake(t("Used an element that this container does not have."));
    if (reason === reasons.overlapping)
      throw mistake(
        t("Copied between two places that overlap. Use memmove for that."),
      );
    if (reason === reasons.nullPointer)
      throw mistake(
        writes ? t("Wrote to a null pointer.") : t("Read from a null pointer."),
      );
    throw mistake(
      writes
        ? t("Wrote to an address where the program has no memory.")
        : t("Read from an address where the program has no memory."),
    );
  }

  function explainValue(kind: number, data: number, a: number, b: number) {
    const { word, type, value } = read;
    // After the file, the line and the column.
    const more = data + 12;
    const tooLarge = (calculation: string, name: string) =>
      t("{calculation} does not fit in {type}.", { calculation, type: name });
    switch (kind) {
      case 0:
      case 1:
      case 2: {
        const of = type(word(more));
        return tooLarge(
          `${value(of, a)} ${"+-*"[kind]} ${value(of, b)}`,
          of.name,
        );
      }
      case 3: {
        const of = type(word(more));
        return tooLarge(`-(${value(of, a)})`, of.name);
      }
      case 4: {
        const of = type(word(more));
        return value(of, b) === "0"
          ? t("Division by zero.")
          : tooLarge(`${value(of, a)} / ${value(of, b)}`, of.name);
      }
      case 5: {
        const left = type(word(more));
        const right = type(word(more + 4));
        const count = value(right, b);
        if (Number(count) < 0 || Number(count) >= left.bits)
          return t(
            "Shifted by {count} bits, but {type} only allows 0 to {most}.",
            { count, type: left.name, most: left.bits - 1 },
          );
        return tooLarge(`${value(left, a)} << ${count}`, left.name);
      }
      case 6: {
        const array = type(word(more));
        return t("Index {index} is outside of the array, which is {type}.", {
          index: value(type(word(more + 4)), a),
          type: array.name,
        });
      }
      case 7:
        return t("Used a null pointer to {type}.", {
          type: type(word(more)).name,
        });
      case 8:
        return t("The size of an array must be positive, but it is {size}.", {
          size: value(type(word(more)), a),
        });
      case 9: {
        return tooLarge(value(type(word(more)), a), type(word(more + 4)).name);
      }
      case 10: {
        const of = type(word(more));
        return t("{value} is not a valid value of {type}.", {
          value: value(of, a),
          type: of.name,
        });
      }
      case 11:
        return t("This function has no result for 0.");
      case 12:
        return t("Argument {number} of this function must not be null.", {
          number: word(more + 12),
        });
      case 13:
        return t("This function must not return a null pointer.");
      case 14:
        return a
          ? t("This calculation with a pointer leaves the memory.")
          : t("Added a number to a null pointer.");
      case 15:
        return t("Reached code that is marked as unreachable.");
      default:
        return t("The function ended without returning a value.");
    }
  }

  const leaks: { number: number; length: number }[] = [];
  return {
    imports: {
      memory_mistake: memoryMistake,
      value_mistake(kind: number, data: number, a: number, b: number): never {
        throw mistake(explainValue(kind, data, a, b), [], {
          file: read.text(read.word(data)).replace(/^(\.\/)+/, ""),
          line: read.word(data + 4),
          column: read.word(data + 8),
        });
      },
      memory_taken: (number: number) => {
        if (!skips(number)) remember(taken, number);
      },
      memory_freed: (number: number) => {
        if (!skips(number)) remember(freed, number);
      },
      memory_leak: (number: number, length: number) => {
        leaks.push({ number, length });
      },
    },
    /** Where the program was when it stopped with `error`. */
    explain(error: Error, message: string) {
      if (error instanceof ProgramMistake) return error;
      const [first, ...callers] = placesOf(error.stack ?? "").slice(0, 20);
      return new ProgramMistake(
        message,
        first
          ? [
              { ...at(first), severity: "error", message },
              ...callers.map((place): Problem => ({
                ...at(place),
                severity: "note",
                message: t("Called from {name}", { name: `${place.name}()` }),
              })),
            ]
          : [],
      );
    },
    /** Memory that was never freed, by the line that asked for it. */
    leaks(exports: WebAssembly.Exports): Problem[] {
      const look = exports.clover_find_leaks as
        ((stack: number) => void) | undefined;
      const stack = exports.__stack_pointer as
        WebAssembly.Global<"i32"> | undefined;
      if (!look || !stack) return [];
      leaks.length = 0;
      look(stack.value);
      const complete = leaks.every(({ number }) => taken.has(number));
      const lines = new Map<
        string,
        { place: Place; bytes: number; blocks: number }
      >();
      for (const { number, length } of leaks) {
        const [place] = placesOf(taken.get(number)?.stack ?? "");
        if (!place) continue;
        const key = `${place.file}:${place.line}`;
        const line = lines.get(key) ?? { place, bytes: 0, blocks: 0 };
        line.bytes += length;
        line.blocks++;
        lines.set(key, line);
      }
      return [...lines.values()].map(({ place, bytes, blocks }) => ({
        ...at(place),
        severity: "warning",
        message: complete
          ? t(
              "Memory allocated here was never freed. Blocks: {blocks}, bytes: {bytes}.",
              { blocks, bytes },
            )
          : t("Memory allocated here was never freed."),
      }));
    },
  };
}
