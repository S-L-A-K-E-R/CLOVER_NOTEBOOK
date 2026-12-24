// Compiles and runs check files, independently of the browser. The caller
// supplies the compiler and the machine that executes the program.
import { headerLimit, limitOf } from "../webLimits.ts";
import type { Language } from "../language.ts";
import { cHeader } from "../cppHeaders.ts";
import type { CppStandard } from "../model.ts";
import type { Picture, Sound } from "../media.ts";
import type { Answer, Event, Source } from "../runtime/protocol.ts";
import {
  checkProgram,
  checksIn,
  parseChecks,
  type Check,
  type CheckFile,
  type Shape,
} from "./plan.ts";

export type Status = "works" | "broken" | "unavailable";
export type Result = {
  title: string;
  names: string[];
  status: Status;
  detail?: string;
};
export type Machine = {
  compile: (
    code: string,
    files: Source[],
    language: Language,
    standard?: CppStandard,
  ) => Promise<{ bytes?: Uint8Array<ArrayBuffer>; text: string }>;
  // Resolves once the program ends. `answer` replies to input and frames.
  execute: (
    bytes: Uint8Array<ArrayBuffer>,
    args: string[],
    receive: (event: Event, answer: (reply: Answer) => void) => void,
  ) => Promise<void>;
};
export type Support = { header: string; main: string };

type Observed = {
  verdict?: boolean;
  stdout: string;
  stderr: string;
  draws: Shape[];
  series: unknown[];
  charts: unknown[];
  pictures: unknown[];
  sounds: unknown[];
  inputs: string[];
  exit?: number;
  crash?: string;
};
const observe = (check?: Check): Observed => ({
  stdout: "",
  stderr: "",
  draws: [],
  series: [],
  charts: [],
  pictures: [],
  sounds: [],
  inputs: check?.expected.input?.split("\n") ?? [],
});

// The pixels of a picture that is small enough for one PNG data chunk
function describePicture(
  { title, width, height, png }: Picture,
  inflate: (data: Uint8Array) => Uint8Array,
) {
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  const size = new DataView(bytes.buffer).getUint32(33);
  const rows = inflate(bytes.subarray(41, 41 + size));
  const stride = rows.length / height;
  const channels = (stride - 1) / width;
  const pixels = [];
  for (let i = 0; i < rows.length; i++) {
    const column = (i % stride) - 1;
    if (column < 0) continue;
    // Each byte is stored as its difference to the pixel on the left.
    if (column >= channels) rows[i] += rows[i - channels];
    pixels.push(rows[i].toString(16).padStart(2, "0"));
  }
  return [title, width, height, pixels.join("")];
}
function describeSound({ title, seconds, wav }: Sound) {
  const samples = new Int16Array(wav.slice(44, 44 + 16).buffer);
  return [title, seconds, [...samples]];
}
const quote = (value: unknown) => JSON.stringify(value);

// Explain the first difference between what happened and what should have.
export function problem({ expected }: Check, seen: Observed) {
  const ends = expected.exits !== undefined || expected.traps;
  if (expected.traps) {
    if (seen.crash === undefined) return "It should stop the program.";
  } else if (seen.crash !== undefined) return `It crashed: ${seen.crash}`;
  if (seen.exit !== expected.exits)
    return seen.exit === undefined
      ? `It should exit with code ${expected.exits}.`
      : `It ended the program with code ${seen.exit}.`;
  if (!ends && !seen.verdict) return "It gave a wrong result.";
  const text = seen.stdout.replace(/\n$/, "");
  if (text !== (expected.prints ?? ""))
    return `It printed ${quote(text)} instead of ${quote(expected.prints ?? "")}.`;
  if (!seen.stderr.includes(expected.errors ?? ""))
    return `Its error output was ${quote(seen.stderr)} instead of ${quote(expected.errors)}.`;
  if (expected.draws && quote(seen.draws) !== quote(expected.draws))
    return `It drew ${quote(seen.draws)} instead of ${quote(expected.draws)}.`;
  if (expected.plots && quote(seen.series) !== quote(expected.plots))
    return `It plotted ${quote(seen.series)} instead of ${quote(expected.plots)}.`;
  for (const kind of ["charts", "pictures", "sounds"] as const)
    if (expected[kind] && quote(seen[kind]) !== quote(expected[kind]))
      return `Its ${kind} were ${quote(seen[kind])} instead of ${quote(expected[kind])}.`;
}

// Run compiled checks. When one ends the program, start again after it.
async function execute(
  machine: Machine,
  bytes: Uint8Array<ArrayBuffer>,
  checks: Check[],
  record: (check: Check, problem?: string) => void,
) {
  const { unzlibSync } = await import("fflate");
  for (let next = 0; next < checks.length;) {
    const first = next;
    let current: Check | undefined;
    let seen = observe();
    let pending = "";
    const finish = () => {
      if (current) record(current, problem(current, seen));
      current = undefined;
    };
    // main.c marks each check between the control characters 1 and 2.
    const read = (text: string) => {
      pending += text;
      for (;;) {
        const start = pending.indexOf("\x01");
        if (start < 0) {
          seen.stdout += pending;
          pending = "";
          return;
        }
        const end = pending.indexOf("\x02", start);
        seen.stdout += pending.slice(0, start);
        pending = pending.slice(start);
        if (end < 0) return;
        const [event, value] = [pending[1], +pending.slice(2, end - start)];
        pending = pending.slice(end - start + 1);
        if (event === "B") {
          current = checks[value];
          seen = observe(current);
          next = value + 1;
        } else {
          seen.verdict = value === 1;
          finish();
        }
      }
    };
    await machine.execute(bytes, [String(first)], (event, answer) => {
      if (event.type === "output") {
        if (event.stderr) seen.stderr += event.text;
        else read(event.text);
      } else if (event.type === "input")
        answer({ input: seen.inputs.shift() ?? null });
      else if (event.type === "frame") {
        for (const [op, x, y, a, b, color, label] of event.draw)
          seen.draws.push([
            op,
            x,
            y,
            a,
            b,
            (color >>> 0).toString(16).padStart(8, "0"),
            label,
          ]);
        answer({
          controls: current?.expected.controls ?? {
            x: 0,
            y: 0,
            keys: [],
            buttons: 0,
          },
        });
      } else if (event.type === "series") seen.series.push(...event.series);
      else if (event.type === "charts") seen.charts.push(...event.charts);
      else if (event.type === "picture")
        seen.pictures.push(describePicture(event.picture, unzlibSync));
      else if (event.type === "sound")
        seen.sounds.push(describeSound(event.sound));
      else if (event.type === "exit") seen.exit = event.code;
      else if (event.type === "failed") seen.crash = event.message;
    });
    finish();
    // Nothing started, so another attempt would end the same way.
    if (next === first) {
      const reason = seen.crash ?? "The program ended before the check.";
      for (const check of checks.slice(first)) record(check, reason);
      return;
    }
  }
}

export async function checkLibrary(
  header: string,
  source: string,
  support: Support,
  machine: Machine,
  language: Language = "c",
  c23 = false,
): Promise<Result[]> {
  // <cstdio> has the checks of <stdio.h>.
  const file: CheckFile = parseChecks(
    source.replace(`<${cHeader(header)}>`, `<${header}>`),
  );
  const selected = checksIn(file, c23);
  const results = new Map<Check, Result>();
  const record = (check: Check, detail?: string) => {
    const { title, names } = check;
    const limit = limitOf(header, names, language, c23);
    results.set(
      check,
      detail === undefined
        ? { title, names, status: "works" }
        : limit
          ? { title, names, status: "unavailable", detail: limit }
          : { title, names, status: "broken", detail },
    );
  };
  const compile = (checks: Check[]) =>
    machine.compile(
      checkProgram(file, checks, language),
      [
        { path: "check.h", content: support.header },
        { path: "clover_check_main.c", content: support.main },
      ],
      language,
      checks[0]?.expected.standard,
    );
  // One missing function stops the whole build. Split the checks until only
  // the ones that cannot be built are left.
  const build = async (checks: Check[], whole = false): Promise<void> => {
    if (!checks.length) return;
    const { bytes, text } = await compile(checks);
    if (bytes) return execute(machine, bytes, checks, record);
    if (checks.length === 1)
      return record(checks[0], text || "It does not compile.");
    if (whole) {
      const empty = await compile([]);
      if (!empty.bytes) {
        for (const check of checks) record(check, empty.text);
        return;
      }
    }
    const middle = checks.length >> 1;
    await build(checks.slice(0, middle));
    await build(checks.slice(middle));
  };
  if (headerLimit(header, language, c23)) await build(selected, true);
  else {
    // Known gaps would break the shared build, so each one gets its own.
    const limited = selected.filter((c) =>
      limitOf(header, c.names, language, c23),
    );
    const others = selected.filter((c) => !limited.includes(c));
    for (const standard of new Set(others.map((c) => c.expected.standard)))
      await build(
        others.filter((c) => c.expected.standard === standard),
        true,
      );
    for (const check of limited) await build([check]);
  }
  return selected.map((check) => results.get(check)!);
}
