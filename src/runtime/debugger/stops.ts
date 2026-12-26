// Puts a call of clover_debug_line, from scripts/debugger.c, before each line of
// the user's source in a compiled program. Nothing else changes, so that Clang
// needs to know nothing about it, and every form of C and C++ works.
import { reader, wasmSections } from "../bytes.ts";
import type { Row } from "../debugLines.ts";
import type { CodeFunction } from "./debugInfo.ts";

export type Point = {
  file: string;
  line: number;
  function: CodeFunction;
  // Where the instructions of the line are, as in `Row`.
  address: number;
  // The first one of its function.
  entry: boolean;
};

const encoded = (value: number) => {
  const bytes: number[] = [];
  do {
    bytes.push((value & 127) | (value > 127 ? 128 : 0));
    value >>>= 7;
  } while (value);
  return bytes;
};
// Constants have a sign, so a last group of bits must not look negative.
const encodedConstant = (value: number) => {
  const bytes: number[] = [];
  for (; value > 63; value >>>= 7) bytes.push((value & 127) | 128);
  return [...bytes, value];
};

/** Skips where blocks and loops begin. */
function insideOf(wasm: Uint8Array, start: number) {
  const read = reader(wasm, start);
  let at = start;
  while (wasm[at] === 2 || wasm[at] === 3) {
    // Their results: none, one type, or the number of a type.
    read.at = at + 1;
    read.signed();
    at = read.at;
  }
  return at;
}

/** Where a program can stop: at the start of each line that does something. */
function pointsOf(
  // The instructions, which the addresses count from.
  code: Uint8Array,
  rows: Row[],
  functions: Map<number, CodeFunction>,
  bodies: { start: number; end: number }[],
  isOwn: (file: string) => boolean,
) {
  const points: Point[] = [];
  let next = 0;
  for (const { start, end } of bodies) {
    const found = functions.get(start);
    while (next < rows.length && rows[next].address < start) next++;
    if (!found || found.implicit) continue;
    let began = false;
    for (; next < rows.length && rows[next].address < end; next++) {
      const { address, file, line, body, end: over } = rows[next];
      // Before that, the function has no place for its variables yet.
      began ||= body;
      if (!began || over || !line) continue;
      // Of several at one place, the last says what comes.
      const after = rows[next + 1];
      // A stop before a loop would only happen once.
      const at = insideOf(code, address);
      if (after?.address <= at && !after.end && after.line) {
        after.body ||= body;
        continue;
      }
      if (!isOwn(file)) continue;
      const entry = points.at(-1)?.function !== found;
      points.push({ file, line, function: found, address: at, entry });
    }
  }
  return points;
}

/** Returns the changed program and what its points are, by number. */
export function withStops(
  wasm: Uint8Array,
  rows: Row[],
  functions: Map<number, CodeFunction>,
  isOwn: (file: string) => boolean,
) {
  const sections = wasmSections(wasm);
  const code = sections.find(({ kind }) => kind === 10);
  const exported = sections.find(({ kind }) => kind === 7);
  if (!code || !exported) throw Error("The program has no code.");
  const read = reader(wasm, exported.start);
  let hook: number | undefined;
  for (let left = read.unsigned(); left; left--) {
    const name = read.name(read.unsigned());
    read.byte();
    const index = read.unsigned();
    if (name === "clover_debug_line") hook = index;
  }
  if (hook === undefined) throw Error("The program can't be debugged.");

  read.at = code.start;
  const count = read.unsigned();
  const bodies: { start: number; end: number }[] = [];
  for (let left = count; left; left--) {
    const end = read.unsigned() + read.at;
    bodies.push({ start: read.at - code.start, end: end - code.start });
    read.at = end;
  }
  const points = pointsOf(
    wasm.subarray(code.start, code.end),
    rows,
    functions,
    bodies,
    isOwn,
  );

  const call = [0x10, ...encoded(hook)];
  const parts: Uint8Array[] = [Uint8Array.from(encoded(count))];
  let next = 0;
  for (const { start, end } of bodies) {
    const pieces: Uint8Array[] = [];
    let from = start;
    for (; next < points.length && points[next].address < end; next++) {
      const { address, function: around } = points[next];
      const { kind, index } = around.base ?? { kind: "global", index: 0 };
      pieces.push(
        wasm.subarray(code.start + from, code.start + address),
        Uint8Array.from([
          kind === "local" ? 0x20 : 0x23,
          ...encoded(index),
          0x41,
          ...encodedConstant(next),
          ...call,
        ]),
      );
      from = address;
    }
    pieces.push(wasm.subarray(code.start + from, code.start + end));
    const size = pieces.reduce((sum, { length }) => sum + length, 0);
    parts.push(Uint8Array.from(encoded(size)), ...pieces);
  }

  const size = parts.reduce((sum, { length }) => sum + length, 0);
  // What is only for debuggers was read already. The browser needs none of it.
  const kept = sections.filter(({ kind }) => kind && kind !== 10);
  const names = sections.find(({ name }) => name === "name");
  const before = kept.filter(({ kind }) => kind !== 11);
  const data = kept.filter(({ kind }) => kind === 11);
  const pieces = [
    wasm.subarray(0, 8),
    ...before.flatMap((part) => copy(wasm, part)),
    Uint8Array.from([10, ...encoded(size)]),
    ...parts,
    ...data.flatMap((part) => copy(wasm, part)),
    ...(names ? named(wasm, names) : []),
  ];
  const bytes = new Uint8Array(
    pieces.reduce((sum, { length }) => sum + length, 0),
  );
  let at = 0;
  for (const piece of pieces) {
    bytes.set(piece, at);
    at += piece.length;
  }
  return { bytes, points, code: code.start };
}

/** How much of the stack a function keeps for its variables. */
export function stackSize(wasm: Uint8Array, start: number) {
  const read = reader(wasm, start);
  for (let left = read.unsigned(); left; left--) {
    read.unsigned();
    read.byte();
  }
  // It starts by taking that from the stack pointer: global.get, i32.const.
  if (read.byte() !== 0x23 || read.unsigned() || read.byte() !== 0x41) return 0;
  return Math.max(0, read.signed());
}

const copy = (
  wasm: Uint8Array,
  { kind, start, end }: { kind: number; start: number; end: number },
) => [
  Uint8Array.from([kind, ...encoded(end - start)]),
  wasm.subarray(start, end),
];

// The names of functions, which explain where a program crashed.
const named = (
  wasm: Uint8Array,
  { start, end }: { start: number; end: number },
) => [
  Uint8Array.from([0, ...encoded(end - start + 5), 4]),
  new TextEncoder().encode("name"),
  wasm.subarray(start, end),
];
