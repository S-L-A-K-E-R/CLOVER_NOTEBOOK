import type { Language } from "../language.ts";
import type { Captures } from "./watch.ts";
import type { Timing } from "./profiler.ts";
import type { Recording } from "./recording.ts";
import type { Settings, Series } from "../model.ts";
import type { Chart } from "../charts.ts";
import type { Picture, Sound } from "../media.ts";
import type { Problem } from "../notebook.ts";
import type { LibraryBuild } from "../userLibraries/use.ts";
import type { Breakpoint, DebugCommand, Stopped } from "./debugger/protocol.ts";
export type Source = { path: string; content: string };
// A program reads the exact bytes of a file.
export type RunFile = { path: string; data: Uint8Array };
export type Build = {
  base: string;
  notebook?: boolean;
  fileName: string;
  code: string;
  files: Source[];
  // Those that the user added and this program includes.
  libraries?: LibraryBuild[];
  settings: Settings;
  // Where the project keeps its headers, and "NAME" or "NAME=value" for each of
  // its macros. See project/projectOptions.ts.
  include?: string[];
  defines?: string[];
  // Finds mistakes with memory and arithmetic while the program runs.
  checked?: boolean;
  // Lets the user stop it anywhere and look at its variables.
  debug?: boolean;
};
// A build whose answer goes to `reply` instead, so that it can't be taken for a run.
export type TrialBuild = Build & { trial: { reply: MessagePort } };
export type CompletionQuery = Build & {
  completion: {
    line: number;
    column: number;
    // A header can be in either, whatever its name is.
    language: Language;
    // A newer query of the same kind replaces one that still waits.
    kind: "names" | "parameters";
    reply: MessagePort;
  };
};
// What Clang understands of a program, or only its mistakes. See clangTree.ts.
export type LookQuery = Build & {
  look: {
    language: Language;
    only?: "mistakes";
    reply: MessagePort;
  };
};
// The mistakes in a program, while the user types. A newer one replaces it.
export type CheckQuery = Build & {
  check: {
    language: Language;
    // A header by itself, whose functions nothing uses.
    header: boolean;
    reply: MessagePort;
  };
};
export type Looked = { text: string } | { error: string };
export type Compiled =
  | { type: "loading"; percent: number }
  | { type: "compiling" }
  | {
      type: "compiled";
      bytes?: Uint8Array<ArrayBuffer>;
      text: string;
      problems: Problem[];
    }
  | { type: "failed"; message: string };
export type Execute = {
  fileName: string;
  bytes: Uint8Array<ArrayBuffer>;
  args: string[];
  files: RunFile[];
  folders?: string[];
  bridge: string;
  visualize?: boolean;
  coverage?: number;
  profile?: number;
  watches?: number;
  checked?: boolean;
  debug?: { breakpoints: Breakpoint[] };
  notebook?: {
    count: number;
    previous: Trace[];
    ordered?: boolean;
    // C++ objects are destroyed only for this program. The next cell has them.
    livesOn?: boolean;
  };
};
// Host values needed to reproduce a completed step in a new Wasm instance.
// These exist only in the current page and never enter a workspace or .ccnb.
export type Observation =
  | { type: "input"; input: string | null }
  | { type: "frame"; controls: Controls; dt: number }
  | { type: "time"; seconds: number }
  | { type: "clock"; bytes: Uint8Array }
  | { type: "random"; bytes: Uint8Array };
export type Trace = Observation[];
export type Controls = {
  x: number;
  y: number;
  keys: number[];
  buttons: number;
  // Since the previous frame: typed characters, and wheel steps upward
  typed?: string;
  wheel?: number;
};
export type Draw = [number, number, number, number, number, number, string];
export type Frame = {
  type: "frame";
  width: number;
  height: number;
  title: string;
  draw: Draw[];
};
export type Event =
  | { type: "profile"; timings: Timing[]; incomplete: boolean }
  | { type: "coverage"; hits: Float64Array }
  | { type: "recording"; data: Recording }
  | { type: "cell"; index: number }
  | { type: "output"; text: string; stderr: boolean }
  | { type: "series"; series: Series[] }
  | { type: "charts"; charts: Chart[] }
  | { type: "picture"; picture: Picture }
  | { type: "sound"; sound: Sound }
  | { type: "input"; ticket?: string }
  | (Frame & { ticket?: string })
  | { type: "stopped"; stopped: Stopped; ticket?: string }
  | {
      type: "exit";
      code: number;
      files: { name: string; data: Uint8Array }[];
      traces?: Trace[];
      captures?: Captures;
      // Memory that a run with checks never freed.
      leaks?: Problem[];
    }
  // `problems` say where it happened, in a run with checks.
  | { type: "failed"; message: string; problems?: Problem[] };
export type Answer = {
  input?: string | null;
  controls?: Controls;
  debug?: DebugCommand;
};
export const err = (e: unknown) => (e instanceof Error ? e.message : String(e));
