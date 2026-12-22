import { basename, dirname, join, parents } from "./paths.ts";
import type { ThemeSettings } from "./theme.ts";
import { defaultZoom } from "./zoom.ts";

export type Kind = "code" | "markdown" | "declarations";
export type Series = { name: string; points: [number, number][] };
export type Output = {
  text: string;
  series: Series[];
  stale?: boolean;
  error?: boolean;
};
export type Cell = { id: string; kind: Kind; source: string; output?: Output };
export type ExecutionMode = "free" | "top-to-bottom";
export type Doc = {
  id: string;
  // Path from the workspace root, such as "main.c" or "src/list.c".
  name: string;
  source: string;
  cells?: Cell[];
  executionMode?: ExecutionMode;
};
export type Workspace = {
  files: Doc[];
  tabs: string[];
  active: string;
  name: string;
  // Folders to keep even when empty. Those that hold files may be missing here:
  // use allFolders to list every folder.
  folders?: string[];
  // Present once the workspace has been synced with GitHub.
  sync?: SyncState;
};
// What this device and GitHub had in common after the last sync. It is saved with
// the workspace it describes: a newer or older copy would make a sync mistake old
// code for an edit.
export type SyncState = {
  // The same on every device, whatever the workspace is called.
  id: string;
  // GitHub's number for the repository, which survives renaming it.
  repository: number;
  name: string;
  folders: string[];
  // Git blob hash of each file, by path.
  files: Record<string, string>;
};
export const standards = [
  "c23",
  "c17",
  "c11",
  "c99",
  "c90",
  "gnu23",
  "gnu17",
  "gnu11",
  "gnu99",
  "gnu90",
] as const;
export type Standard = (typeof standards)[number];
// ISO/IEC 9899 publication years can differ from the revision names.
export const standardYears: Partial<Record<Standard, number>> = {
  c23: 2024,
  c17: 2018,
  c11: 2011,
  c99: 1999,
  c90: 1990,
} satisfies Record<Extract<Standard, `c${string}`>, number>;
// Only the separate developer build enables unfinished standards.
export const c23Preview = import.meta.env?.MODE === "c23-preview";
export const comingSoon =
  "Coming soon. We’re finishing C23 support in the standard library.";
export function isC23(standard: Standard) {
  return standard === "c23" || standard === "gnu23";
}
export function availableStandard(value: unknown): value is Standard {
  return standards.some((id) => id === value && (c23Preview || !isC23(id)));
}
export function restoreStandard(value: unknown): Standard {
  if (availableStandard(value)) return value;
  return value === "gnu23" ? "gnu17" : "c17";
}
export type Dock = "Bottom" | "Right" | "Floating" | "Full screen";
export type Settings = ThemeSettings & {
  standard: Standard;
  optimization: "0" | "1" | "2" | "3" | "s";
  warnings: boolean;
  project: boolean;
  args: string;
  limit: number;
  density: "default" | "compact" | "text";
  // Percent of the automatic interface size. One of zoomLevels in zoom.ts.
  zoom: number;
  font: number;
  indent: number;
  parameterHelp: "Hold Alt" | "Automatic" | "Off";
  wrap: boolean;
  dock: Dock;
  reveal: "On run" | "On input or error" | "Manual";
  clear: boolean;
  inlineErrors: boolean;
  autoComplete: boolean;
};
export const defaults: Settings = {
  standard: "c17",
  optimization: "0",
  warnings: true,
  project: false,
  args: "",
  limit: 30,
  theme: "dark",
  themeColors: {},
  density: "default",
  zoom: defaultZoom,
  font: 14,
  indent: 4,
  parameterHelp: "Hold Alt",
  wrap: false,
  dock: "Bottom",
  reveal: "On run",
  clear: true,
  inlineErrors: true,
  autoComplete: true,
};
export const uid = () => crypto.randomUUID();
export const cell = (kind: Kind = "code", source = ""): Cell => ({
  id: uid(),
  kind,
  source,
});
export const emptyOutput = (): Output => ({ text: "", series: [] });
export const hello = `#include <stdio.h>

int main(void) {
    printf("Hello, Clover!\\n");
    return 0;
}
`;
export function validName(name: string) {
  return (
    /^[a-zA-Z0-9_][a-zA-Z0-9_. -]{0,88}\.(c|h|ccnb|txt|md|csv|json|dat)$/.test(
      name,
    ) && !name.startsWith("__wasm_idle_build.")
  );
}
// A folder can never share its name with a file, because it cannot end in a file
// extension. Clang keeps its own files in __wasm_idle_build.
export function validFolder(path: string) {
  return (
    path.length <= 180 &&
    path
      .split("/")
      .every(
        (part) =>
          /^[a-zA-Z0-9_]([a-zA-Z0-9_. -]{0,62}[a-zA-Z0-9_-])?$/.test(part) &&
          !/\.(c|h|ccnb|txt|md|csv|json|dat)$/i.test(part) &&
          part.toLowerCase() !== "__wasm_idle_build",
      )
  );
}
export function validPath(path: string) {
  const folder = dirname(path);
  if (path.startsWith("/")) return false;
  return (!folder || validFolder(folder)) && validName(basename(path));
}
export function allFolders(w: { files: Doc[]; folders?: string[] }) {
  return [
    ...new Set([
      ...(w.folders ?? []).flatMap((path) => [...parents(path), path]),
      ...w.files.flatMap((f) => parents(f.name)),
    ]),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
export function newDoc(name: string, source?: string): Doc {
  if (!validPath(name))
    throw Error(
      "Use a simple filename ending in .c, .h, .ccnb, .md, .txt, .csv, .dat or .json.",
    );
  const id = uid();
  if (name.endsWith(".ccnb"))
    return {
      id,
      name,
      source: "",
      ...(source === undefined
        ? { cells: [cell()], executionMode: "free" }
        : decodeNotebook(source)),
    };
  return { id, name, source: source ?? (name.endsWith(".c") ? hello : "") };
}
export function unique(path: string, files: Doc[]) {
  const name = basename(path);
  const ext = name.lastIndexOf(".");
  let next = path,
    i = 1;
  while (files.some((f) => f.name.toLowerCase() === next.toLowerCase())) {
    const suffix = "-" + ++i;
    next = join(
      dirname(path),
      name.slice(0, Math.min(ext, 89 - suffix.length)) +
        suffix +
        name.slice(ext),
    );
  }
  return next;
}
export function serialize(file: Doc, includeOutput = true) {
  if (!file.cells) return file.source;
  return (
    JSON.stringify(
      {
        format: "clover-c-notebook",
        version: 1,
        executionMode:
          file.executionMode === "top-to-bottom"
            ? file.executionMode
            : undefined,
        cells: file.cells.map(({ kind, source, output }) => ({
          kind,
          source,
          output: includeOutput ? output : undefined,
        })),
      },
      null,
      2,
    ) + "\n"
  );
}
export const MAX_FILE = 4 * 1024 * 1024;
function readOutput(o: Output): Output {
  if (
    !o ||
    typeof o.text !== "string" ||
    !Array.isArray(o.series) ||
    o.series.length > 16
  )
    throw Error("Invalid cell output.");
  const series = o.series.map((s) => {
    if (
      !s ||
      typeof s.name !== "string" ||
      s.name.length > 512 ||
      !Array.isArray(s.points) ||
      s.points.length > 20000 ||
      !s.points.every(
        (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
      )
    )
      throw Error("Invalid plot data.");
    return { name: s.name, points: s.points };
  });
  return {
    text: o.text,
    series,
    stale: o.stale === true || undefined,
    error: o.error === true || undefined,
  };
}
export function decodeNotebook(source: string): {
  cells: Cell[];
  executionMode: ExecutionMode;
} {
  let data;
  try {
    data = JSON.parse(source);
  } catch {
    throw Error("This .ccnb file is not valid JSON.");
  }
  if (
    !data ||
    data.format !== "clover-c-notebook" ||
    data.version !== 1 ||
    !Array.isArray(data.cells) ||
    data.cells.length > 200
  )
    throw Error("Expected a CLOVER notebook (version 1, up to 200 cells).");
  const { executionMode = "free" } = data;
  if (executionMode !== "free" && executionMode !== "top-to-bottom")
    throw Error("Unknown notebook execution mode.");
  const cells = data.cells.map((c: Cell, i: number) => {
    if (
      !c ||
      !["code", "markdown", "declarations"].includes(c.kind) ||
      typeof c.source !== "string"
    )
      throw Error(`Invalid cell ${i + 1}.`);
    return {
      ...cell(c.kind, c.source),
      output: c.output === undefined ? undefined : readOutput(c.output),
    };
  });
  return { executionMode, cells: cells.length ? cells : [cell()] };
}
export function staleCell(c: Cell): Cell {
  return c.output && !c.output.stale
    ? { ...c, output: { ...c.output, stale: true } }
    : c;
}
export function argv(command: string) {
  const words: string[] = [];
  let quote = "",
    escape = false,
    word = "",
    active = false;
  for (const ch of command) {
    if (escape) {
      word += ch;
      escape = false;
    } else if (ch === "\\" && quote !== "'") {
      escape = true;
      active = true;
    } else if (quote) {
      if (ch === quote) quote = "";
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      active = true;
    } else if (/\s/.test(ch)) {
      if (active) words.push(word);
      active = false;
      word = "";
    } else {
      active = true;
      word += ch;
    }
  }
  if (quote || escape)
    throw Error("Close the quote or escape in program arguments.");
  if (active) words.push(word);
  return words;
}
