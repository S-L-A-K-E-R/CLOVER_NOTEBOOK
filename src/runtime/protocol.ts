import type { Settings, Series } from "../model.ts";
import type { Problem } from "../notebook.ts";
export type Source = { path: string; content: string };
export type Build = {
  base: string;
  fileName: string;
  code: string;
  files: Source[];
  settings: Settings;
};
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
  files: Source[];
  bridge: string;
};
export type Controls = {
  x: number;
  y: number;
  keys: number[];
  buttons: number;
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
  | { type: "cell"; index: number }
  | { type: "output"; text: string; stderr: boolean }
  | { type: "series"; series: Series[] }
  | { type: "input"; ticket?: string }
  | (Frame & { ticket?: string })
  | { type: "exit"; code: number; files: { name: string; data: Uint8Array }[] }
  | { type: "failed"; message: string };
export type Answer = { input?: string | null; controls?: Controls };
export const err = (e: unknown) => (e instanceof Error ? e.message : String(e));
