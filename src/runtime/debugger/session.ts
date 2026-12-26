// Runs a program in the debugger. It decides where the program stops, and tells
// the page what is there: the functions that are running and their variables.
import { msg } from "../../i18n/translate.ts";
import { reader, wasmSections } from "../bytes.ts";
import { lineTable } from "../debugLines.ts";
import type { Answer } from "../protocol.ts";
import {
  debugInfo,
  type Scope,
  type Type,
  type Variable,
} from "./debugInfo.ts";
import { evaluate, holds, Unsupported } from "./expression.ts";
import type { DebugCommand, DebugStart, Go, Row, Stopped } from "./protocol.ts";
import { stackSize, withStops } from "./stops.ts";
import { Unreadable, values, type Item, type Part } from "./values.ts";

type Exports = WebAssembly.Exports & {
  memory: WebAssembly.Memory;
  clover_debug_state: () => number;
  __tls_base?: WebAssembly.Global<"i32">;
};
// The numbers of `clover_debug` in scripts/debugger.c, in their order.
const state = {
  frames: 0,
  depth: 1,
  most: 2,
  limit: 3,
  armed: 4,
  functions: 5,
};
const mostFrames = 65536;
const mostShown = 200;
const everywhere = 0xffffffff;
const pageSize = 65536;

/** Which function each entry of the table of functions is. */
function functionTable(wasm: Uint8Array) {
  const sections = wasmSections(wasm);
  const part = (kind: number) => sections.find((one) => one.kind === kind);
  const found = new Map<number, number>();
  const elements = part(9);
  const code = part(10);
  if (!elements || !code) return found;
  let imported = 0;
  const imports = part(2);
  if (imports) {
    const read = reader(wasm, imports.start);
    for (let left = read.unsigned(); left; left--) {
      read.name(read.unsigned());
      read.name(read.unsigned());
      const kind = read.byte();
      if (kind === 0) {
        imported++;
        read.unsigned();
      } else if (kind === 3 || kind === 1) {
        read.byte();
        const limits = read.byte();
        if (kind === 1) {
          read.unsigned();
          if (limits & 1) read.unsigned();
        }
      } else if (kind === 4) {
        read.byte();
        read.unsigned();
      } else {
        const limits = read.byte();
        read.unsigned();
        if (limits & 1) read.unsigned();
      }
    }
  }
  const starts: number[] = [];
  const read = reader(wasm, code.start);
  for (let left = read.unsigned(); left; left--) {
    const end = read.unsigned() + read.at;
    starts.push(read.at - code.start);
    read.at = end;
  }
  read.at = elements.start;
  for (let left = read.unsigned(); left; left--) {
    // The linker only writes the simplest form.
    if (read.unsigned() !== 0 || read.byte() !== 0x41) return found;
    const first = read.signed();
    read.byte();
    const count = read.unsigned();
    for (let index = 0; index < count; index++) {
      const start = starts[read.unsigned() - imported];
      if (start !== undefined) found.set(first + index, start);
    }
  }
  return found;
}

/** What the globals of a program start with, if the program defines them. */
function constantGlobals(wasm: Uint8Array) {
  const values: (number | undefined)[] = [];
  let threadLocals: number | undefined;
  for (const { kind, start } of wasmSections(wasm)) {
    const read = reader(wasm, start);
    if (kind === 6)
      for (let left = read.unsigned(); left; left--) {
        read.byte();
        read.byte();
        const constant = read.byte() === 0x41;
        const value = read.signed();
        values.push(constant ? value >>> 0 : undefined);
        read.byte();
      }
    if (kind === 7)
      for (let left = read.unsigned(); left; left--) {
        const name = read.name(read.unsigned());
        const isGlobal = read.byte() === 3;
        const index = read.unsigned();
        if (isGlobal && name === "__tls_base") threadLocals = index;
      }
  }
  return { values, threadLocals };
}

export type DebugSession = ReturnType<typeof debugSession>;
export function debugSession(
  program: Uint8Array,
  isOwn: (file: string) => boolean,
  given: DebugStart,
  exports: () => WebAssembly.Exports,
  /** Shows the page where the program is and waits for what to do. */
  ask: (stopped: Stopped) => Promise<Answer> | Answer,
) {
  const { rows, files } = lineTable(program);
  const info = debugInfo(program, (unit) => files.get(unit) ?? [], isOwn);
  const { bytes, points, code } = withStops(
    program,
    rows,
    info.functions,
    isOwn,
  );
  const numbers = new Map(
    [...info.functions.values()].map((found, index) => [found, index]),
  );
  let table: Map<number, number> | undefined;

  const wasm = () => exports() as Exports;
  const memory = () => wasm().memory.buffer;
  const word = (at: number) => new DataView(memory()).getUint32(at, true);
  const globals = constantGlobals(program);
  const global = (index: number) =>
    index === globals.threadLocals
      ? wasm().__tls_base?.value
      : globals.values[index];
  let about = 0;
  const get = (name: keyof typeof state) => word(about + state[name] * 4);
  const set = (name: keyof typeof state, value: number) =>
    new DataView(memory()).setUint32(about + state[name] * 4, value, true);
  const tools = values({
    memory,
    word: (at) => {
      if (at <= 0 || at + 4 > memory().byteLength)
        throw new Unreadable(msg("Outside of the memory of the program"));
      return word(at);
    },
    global,
    info,
    functionName(index) {
      table ??= functionTable(program);
      return info.functions.get(table.get(index) ?? -1)?.name;
    },
  });

  let { breakpoints, look } = given;
  // By the number of the point.
  let conditions = new Map<number, string>();
  function arm() {
    if (!about) return;
    const armed = new Uint8Array(memory(), get("armed"), points.length);
    armed.fill(0);
    conditions = new Map();
    for (const { file, line, condition } of breakpoints) {
      // A line that does nothing stops at the next one that does.
      let at = Infinity;
      for (const point of points)
        if (point.file === file && point.line >= line)
          at = Math.min(at, point.line);
      points.forEach((point, index) => {
        if (point.file !== file || point.line !== at) return;
        armed[index] = 1;
        if (condition?.trim()) conditions.set(index, condition);
      });
    }
  }

  // What the other threads were doing when they had to wait.
  type Kept = { frames: Uint32Array; limit: number };
  const waiting = new Map<number, Kept>();
  let thread = 0;
  const framesNow = () =>
    new Uint32Array(memory(), get("frames"), get("depth") * 2).slice();

  type Step = {
    go: Go;
    depth: number;
    function?: number;
    thread: number;
  };
  let step: Step | undefined;
  let asked = false;
  let reason: Stopped["reason"] = "step";
  let message: string | undefined;

  function stackOf(id: number) {
    const frames = id === thread ? framesNow() : waiting.get(id)?.frames;
    const list: { base: number; point: number }[] = [];
    for (let index = (frames?.length ?? 0) - 2; index >= 0; index -= 2)
      list.push({ base: frames![index], point: frames![index + 1] });
    return list;
  }

  const covers = ({ ranges }: Scope, address: number) =>
    ranges.some(([from, to]) => address >= from && address < to);
  /** The variables that a line can use, those of the innermost block first. */
  function visible(number: number): Variable[] {
    const point = points[number];
    const own = points.filter((other) => other.function === point.function);
    // Before its own line ran, a variable has no value yet. A loop comes back to
    // its line at another point.
    const isFirst = !own.some(
      ({ line, address }) => line === point.line && address < point.address,
    );
    const found: Variable[] = [];
    const names = new Set<string>();
    const add = (scope: Scope, arguments_: boolean) => {
      for (const inner of scope.inner)
        if (covers(inner, point.address)) add(inner, false);
      for (const variable of scope.variables) {
        const { name, line, file } = variable;
        const later =
          file === point.file &&
          (line > point.line || (line === point.line && isFirst));
        if (later && !(arguments_ && line <= point.function.line)) continue;
        if (names.has(name) || /^__(range|begin|end)\d+$/.test(name)) continue;
        names.add(name);
        found.push(variable);
      }
    };
    add(point.function, true);
    return found;
  }
  const machine = {
    word: (at: number) => word(at),
    global,
  };
  function itemOf(variable: Variable, base: number): Item {
    const at = variable.place(base, machine);
    if (at === undefined) throw new Unreadable(msg("Its place is not known"));
    return { type: variable.type, at };
  }

  function namesAt(frame: { base: number; point: number } | undefined) {
    const variables = frame ? visible(frame.point) : [];
    const around = frame ? points[frame.point].function.name : "";
    return {
      find(name: string): Item | undefined {
        const local = variables.find((variable) => variable.name === name);
        if (local) return itemOf(local, frame!.base);
        const self = variables.find((variable) => variable.name === "this");
        if (self) {
          const object = tools.target(itemOf(self, frame!.base));
          const field = tools.field(object, name);
          if (field) return field;
        }
        // From the namespace of the function outward.
        for (let place = around; ;) {
          place = place.includes("::") ? place.replace(/::[^:]*$/, "") : "";
          const full = place ? place + "::" + name : name;
          const global = info.globals.find((other) => other.name === full);
          if (global) return itemOf(global, 0);
          const constant = info.constantNamed(full);
          if (constant) return constant;
          if (!place) return undefined;
        }
      },
      type: (name: string): Type | undefined => info.typeNamed(name),
    };
  }

  const said = (error: unknown) =>
    error instanceof Unreadable || error instanceof Unsupported
      ? error.message
      : msg("This can't be shown");
  function rowOf(part: Part, path: string, opened: Set<string>): Row {
    const row: Row = {
      name: part.name,
      type: "",
      value: "",
      path,
      inside: false,
    };
    try {
      if ("item" in part) {
        row.type = tools.direct(part.item).type.name;
        row.value = tools.describe(part.item);
      }
      row.inside = tools.hasInside(part);
      if (row.inside && opened.has(path))
        row.rows = tools
          .open(part)
          .map((inner, index) =>
            rowOf(inner, `${path}/${index} ${inner.name}`, opened),
          );
    } catch (error) {
      row.problem = said(error);
    }
    return row;
  }
  function rowsOf(
    list: { name: string; item: () => Item }[],
    kind: string,
    opened: Set<string>,
  ) {
    return list.map(({ name, item }): Row => {
      const path = `${kind}/${name}`;
      try {
        return rowOf({ name, item: item() }, path, opened);
      } catch (error) {
        const problem = said(error);
        return { name, type: "", value: "", problem, path, inside: false };
      }
    });
  }

  function view(): Stopped {
    const ids = [thread, ...[...waiting.keys()].filter((id) => id !== thread)];
    const threads = ids
      .sort((one, two) => one - two)
      .map((id) => ({
        id,
        frames: stackOf(id).map(({ point }) => ({
          name: points[point].function.name,
          file: points[point].file,
          line: points[point].line,
        })),
      }))
      .map(({ id, frames }) => ({
        id,
        // An endless recursion would be too long to show.
        frames: frames.slice(0, mostShown),
        hidden: Math.max(0, frames.length - mostShown),
      }))
      .filter(({ frames }) => frames.length);
    const shown = threads.some(({ id }) => id === look.thread)
      ? look.thread!
      : thread;
    const stack = stackOf(shown);
    const index = Math.min(look.frame, Math.max(0, stack.length - 1));
    const frame = stack.at(index);
    const opened = new Set(look.opened);
    const names = namesAt(frame);
    return {
      reason,
      message,
      threads,
      current: thread,
      thread: shown,
      frame: index,
      variables: rowsOf(
        (frame ? visible(frame.point) : []).map((variable) => ({
          name: variable.name,
          item: () => itemOf(variable, frame!.base),
        })),
        "local",
        opened,
      ),
      globals: rowsOf(
        info.globals
          .filter(({ file }) => isOwn(file))
          .map((variable) => ({
            name: variable.name,
            item: () => itemOf(variable, 0),
          })),
        "global",
        opened,
      ),
      watches: rowsOf(
        look.watches.map((text) => ({
          name: text,
          item: () => evaluate(text, names, tools),
        })),
        "watch",
        opened,
      ),
    };
  }

  function go(way: Go) {
    const depth = get("depth");
    const [top] = stackOf(thread);
    step =
      way === "on"
        ? undefined
        : {
            go: way,
            depth,
            thread,
            function: top && numbers.get(points[top.point].function),
          };
    set(
      "limit",
      way === "on"
        ? 0
        : way === "into"
          ? everywhere
          : way === "over"
            ? depth
            : depth - 1,
    );
    // Only one thread steps.
    for (const other of waiting.values()) other.limit = 0;
  }
  function hear(command: DebugCommand) {
    if (command.breakpoints) {
      breakpoints = command.breakpoints;
      arm();
    }
    if (command.look) look = command.look;
    if (command.pause) {
      asked = true;
      step = undefined;
      set("limit", everywhere);
      for (const other of waiting.values()) other.limit = everywhere;
    }
    if (command.go) go(command.go);
    return !!command.go;
  }
  function stop(): Promise<void> | void {
    look = { ...look, thread: undefined, frame: 0 };
    return wait();
  }
  function wait(): Promise<void> | void {
    for (;;) {
      const answer = ask(view());
      if (answer instanceof Promise)
        return answer.then(({ debug }) => {
          if (!debug || !hear(debug)) return wait();
        });
      if (answer.debug && hear(answer.debug)) return;
    }
  }

  return {
    bytes,
    /** Prepares the program, before its first instruction. */
    start() {
      about = wasm().clover_debug_state();
      const size = mostFrames * 8 + points.length * 13;
      const at = wasm().memory.grow(Math.ceil(size / pageSize)) * pageSize;
      set("frames", at);
      set("most", mostFrames);
      set("functions", at + mostFrames * 8);
      set("armed", at + mostFrames * 8 + points.length * 12);
      const lines = new Map<string, number>();
      new Uint32Array(memory(), get("functions"), points.length * 3).set(
        points.flatMap(({ function: around, file, line, entry }) => {
          const place = file + ":" + line;
          if (!lines.has(place)) lines.set(place, lines.size);
          return [
            numbers.get(around)!,
            stackSize(program, code + around.start),
            lines.get(place)! * 2 + Number(entry),
          ];
        }),
      );
      arm();
      // Without a breakpoint, the first line is as good a place as any.
      if (!breakpoints.length) set("limit", everywhere);
    },
    /** Whether to stop at this point. */
    check(number: number, again: number) {
      const point = points[number];
      const depth = get("depth");
      message = undefined;
      const armed = new Uint8Array(memory(), get("armed") + number, 1)[0];
      if (armed && !again) {
        const condition = conditions.get(number);
        reason = "breakpoint";
        if (!condition) return 1;
        try {
          const [frame] = stackOf(thread);
          if (holds(evaluate(condition, namesAt(frame), tools), tools))
            return 1;
        } catch (error) {
          message = said(error);
          return 1;
        }
      }
      if (depth > get("limit")) return 0;
      // Only a pause stops in the middle of a line.
      if (again && !asked) return 0;
      reason = step ? "step" : asked ? "pause" : "start";
      asked = false;
      // Another call on the same line, after the one that just ended.
      if (
        step?.go === "over" &&
        depth === step.depth &&
        (point.entry || numbers.get(point.function) !== step.function)
      )
        return 0;
      return 1;
    },
    stop,
    /** Shows where the program crashed. It can't go on. */
    crashed(text: string): Promise<void> | void {
      if (!about || !get("depth")) return;
      reason = "crash";
      message = text;
      return stop();
    },
    /** Takes a command while the program runs. */
    receive(command: DebugCommand) {
      if (about) hear(command);
    },
    turn(next: number) {
      if (!about || next === thread) return;
      waiting.set(thread, { frames: framesNow(), limit: get("limit") });
      const kept = waiting.get(next);
      waiting.delete(next);
      thread = next;
      const frames = kept?.frames ?? new Uint32Array();
      new Uint32Array(memory(), get("frames"), frames.length).set(frames);
      set("depth", frames.length / 2);
      set("limit", kept?.limit ?? (step || !get("limit") ? 0 : everywhere));
    },
    ended(id: number) {
      if (id === thread) set("depth", 0);
      else waiting.delete(id);
    },
  };
}
