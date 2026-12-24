import type { LanguageSetting } from "./i18n/languages.ts";
import { isCppSource, type Language, isNotebook } from "./language.ts";
import { basename, dirname, join, parents, splitExtension } from "./paths.ts";
import { readCharts, readSeries, type Chart } from "./charts.ts";
import { mediaLimits, readPictures, type Picture } from "./media.ts";
import { joinFormat, splitFormat, type TextFormat } from "./textFormat.ts";
import { defaultCodeFont, type CodeFont } from "./codeFonts.ts";
import { defaultGlassTransparency } from "./glassTransparency.ts";
import { defaultMinimapLook, type MinimapLook } from "./minimap.ts";
import { defaultMotionSpeed, type MotionSpeed } from "./motionSpeed.ts";
import { defaultPrintOptions, type PrintOptions } from "./print/options.ts";
import { defaultTheme, type ThemeSettings } from "./theme.ts";
import { defaultStrictness, type Strictness } from "./strictness.ts";
import { defaultZoom } from "./zoom.ts";
import { msg, t } from "./i18n/translate.ts";

export type Kind = "code" | "markdown" | "declarations";
export type Series = { name: string; points: [number, number][] };
export type Output = {
  text: string;
  series: Series[];
  charts?: Chart[];
  pictures?: Picture[];
  stale?: boolean;
  error?: boolean;
};
export type Cell = { id: string; kind: Kind; source: string; output?: Output };
export type ExecutionMode = "free" | "top-to-bottom";
export type Doc = {
  id: string;
  // Path from the workspace root, such as "main.c" or "src/list.c".
  name: string;
  // Text with "\n" line endings. Read real files with docFromBytes and write
  // them with fileBytes, which keep the original format.
  source: string;
  format?: TextFormat;
  // The contents of a file that is not text. Its source is empty.
  bytes?: Uint8Array;
  cells?: Cell[];
  executionMode?: ExecutionMode;
  // Only for a notebook in C++. Use languageOf for any file.
  language?: Language;
};
export type Workspace = {
  files: Doc[];
  tabs: string[];
  active: string;
  name: string;
  // Folders to keep even when empty. Those that hold files may be missing here:
  // use allFolders to list every folder.
  folders?: string[];
  // Ids of the files opened last, newest first. Use recentFiles to read them.
  recent?: string[];
  // Present once the workspace has been synced with GitHub.
  sync?: SyncState;
  // Present if the workspace is one branch of a repository on GitHub. Such a
  // workspace is saved with commits and is left out of sync.
  repository?: OpenedRepository;
  // Present while it holds code from a link that the user has not trusted yet.
  // Nothing in it runs until then, and it is not synced. The value says which
  // repository the code is from, if any: "owner/name".
  untrusted?: { repository?: string };
};
// The branch as it was when it was opened or last committed to. The workspace's
// changes are its differences from this.
export type OpenedRepository = {
  // GitHub's number for the repository, which survives renaming it.
  id: number;
  // "owner/name"
  path: string;
  branch: string;
  isPrivate: boolean;
  commit: string;
  // Git blob hash of each file, by path.
  files: Record<string, string>;
  // Notebooks that Clover writes differently from the file on GitHub, for
  // example without outputs. This is the hash of Clover's version, so that
  // opening one is not taken for an edit.
  rewritten: Record<string, string>;
  // Files that Clover can't open. They stay as they are on GitHub.
  skipped: string[];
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
export const comingSoon = msg(
  "Coming soon. We’re finishing C23 support in the standard library.",
);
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
export const cppStandards = [
  "c++26",
  "c++23",
  "c++20",
  "c++17",
  "c++14",
  "c++11",
  "c++03",
  "c++98",
  "gnu++26",
  "gnu++23",
  "gnu++20",
  "gnu++17",
  "gnu++14",
  "gnu++11",
  "gnu++03",
  "gnu++98",
] as const;
export type CppStandard = (typeof cppStandards)[number];
// ISO/IEC 14882 publication years. C++26 is not published yet.
export const cppStandardYears: Partial<Record<CppStandard, number>> = {
  "c++23": 2024,
  "c++20": 2020,
  "c++17": 2017,
  "c++14": 2014,
  "c++11": 2011,
  "c++03": 2003,
  "c++98": 1998,
};
export const restoreCppStandard = (value: unknown): CppStandard =>
  cppStandards.find((id) => id === value) ?? "c++23";
export type ParameterHelp = "Hold Ctrl" | "Automatic" | "Off";
// It was Alt before, which also opens the menu bar in Firefox.
export const restoreParameterHelp = (value: unknown): ParameterHelp =>
  value === "Automatic" || value === "Off" ? value : "Hold Ctrl";
export type Dock = "Bottom" | "Right" | "Floating" | "Full screen";
export type Settings = ThemeSettings & {
  language: LanguageSetting;
  standard: Standard;
  cppStandard: CppStandard;
  optimization: "0" | "1" | "2" | "3" | "s";
  strictness: Strictness;
  /** The setup window was shown, or closed, once. */
  setUp: boolean;
  project: boolean;
  args: string;
  limit: number;
  density: "default" | "compact" | "text";
  // Percent of the automatic interface size. One of zoomLevels in zoom.ts.
  zoom: number;
  motionSpeed: MotionSpeed;
  // See ui/liquidGlass.
  liquidGlass: boolean;
  glassTransparency: number;
  codeFont: CodeFont;
  font: number;
  // Draw pairs such as != as one symbol.
  ligatures: boolean;
  indent: number;
  parameterHelp: ParameterHelp;
  wrap: boolean;
  minimap: boolean;
  minimapLook: MinimapLook;
  dock: Dock;
  /** The soft animation in the empty terminal. */
  terminalLife: boolean;
  reveal: "On run" | "On input or error" | "Manual";
  clear: boolean;
  inlineErrors: boolean;
  autoComplete: boolean;
  print: PrintOptions;
};
export const defaults: Settings = {
  language: "auto",
  standard: "c17",
  cppStandard: "c++23",
  optimization: "0",
  strictness: defaultStrictness,
  setUp: false,
  project: false,
  args: "",
  limit: 30,
  ...defaultTheme("dark"),
  density: "default",
  zoom: defaultZoom,
  motionSpeed: defaultMotionSpeed,
  liquidGlass: true,
  glassTransparency: defaultGlassTransparency,
  codeFont: defaultCodeFont,
  font: 14,
  ligatures: false,
  indent: 4,
  parameterHelp: "Hold Ctrl",
  wrap: false,
  minimap: true,
  minimapLook: defaultMinimapLook,
  dock: "Bottom",
  terminalLife: true,
  reveal: "On run",
  clear: true,
  inlineErrors: true,
  autoComplete: true,
  print: defaultPrintOptions,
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
export const helloCpp = `#include <iostream>

int main() {
    std::cout << "Hello, Clover!\\n";
}
`;
export const startOf = (name: string) =>
  name.endsWith(".c") ? hello : isCppSource(name) ? helloCpp : "";
// Names that every system can store. A leading "-" would read as a compiler
// option.
const portable = (name: string) =>
  !/[\x00-\x1f\x7f<>:"/\\|?*]|^[ -]|[ .]$/.test(name);

export const maxName = 94;
// Clang keeps its own files in __wasm_idle_build.
export function validName(name: string) {
  return (
    name.length > 0 &&
    name.length <= maxName &&
    portable(name) &&
    !/^__wasm_idle_build(\.|$)/i.test(name)
  );
}
// A folder named like a source or data file is most likely a mistake. Git's own
// data is never part of a workspace.
export function validFolder(path: string) {
  return (
    path.length <= 180 &&
    path
      .split("/")
      .every(
        (part) =>
          part.length > 0 &&
          part.length <= 64 &&
          portable(part) &&
          !/\.(c|h|ccnb|cppcnb|txt|md|csv|json|dat)$/i.test(part) &&
          !["__wasm_idle_build", ".git"].includes(part.toLowerCase()),
      )
  );
}
export function validPath(path: string) {
  const folder = dirname(path);
  // Sync keeps its own details in a root file with this name.
  if (path.startsWith("/") || path.toLowerCase() === ".clover.json")
    return false;
  return (!folder || validFolder(folder)) && validName(basename(path));
}
export const { compare: compareNames } = new Intl.Collator(undefined, {
  numeric: true,
});
export function allFolders(w: { files: Doc[]; folders?: string[] }) {
  return [
    ...new Set([
      ...(w.folders ?? []).flatMap((path) => [...parents(path), path]),
      ...w.files.flatMap((f) => parents(f.name)),
    ]),
  ].sort(compareNames);
}
export function checkPath(path: string) {
  if (!validPath(path))
    throw Error(
      t(
        'Choose a shorter filename without < > : " \\ | ? * or a dot or space at the end.',
      ),
    );
}
export function newDoc(name: string, source?: string): Doc {
  checkPath(name);
  const id = uid();
  if (isNotebook(name))
    return {
      id,
      name,
      source: "",
      ...(source === undefined
        ? { cells: [cell()], executionMode: "free" }
        : decodeNotebook(source)),
      // Its name says it.
      ...(name.endsWith(".cppcnb") && { language: undefined }),
    };
  return {
    id,
    name,
    ...splitFormat(source ?? startOf(name)),
  };
}
// A free path for a new file. A folder can hold the wanted name too.
export function unique(path: string, files: Doc[], folders: string[] = []) {
  const [stem, extension] = splitExtension(basename(path));
  const taken = new Set(
    [...files.map((f) => f.name), ...allFolders({ files, folders })].map((p) =>
      p.toLowerCase(),
    ),
  );
  let next = path,
    i = 1;
  while (taken.has(next.toLowerCase())) {
    const suffix = "-" + ++i;
    next = join(
      dirname(path),
      stem.slice(0, maxName - suffix.length - extension.length) +
        suffix +
        extension,
    );
  }
  return next;
}
// Importing refuses larger files.
export const MAX_FILE = 4 * 1024 * 1024;
export function serialize(file: Doc, includeOutput = true) {
  const { cells } = file;
  if (!cells) return joinFormat(file);
  const write = (outputs: (Output | undefined)[]) =>
    JSON.stringify(
      {
        format: "clover-c-notebook",
        version: 1,
        executionMode:
          file.executionMode === "top-to-bottom"
            ? file.executionMode
            : undefined,
        // Only for a C++ notebook that is still a .ccnb file.
        language: file.language === "c++" ? file.language : undefined,
        cells: cells.map(({ kind, source }, i) => ({
          kind,
          source,
          output: outputs[i],
        })),
      },
      null,
      2,
    )
      // Keep the values of a chart on one line, not one line for each value.
      // Text cannot match, because JSON writes its line breaks as \n.
      .replace(/"values": \[\n[^\]]*\]/g, (list) =>
        list.replace(/\n\s*/g, ""),
      ) + "\n";
  const outputs = cells.map(({ output }) =>
    includeOutput ? output : undefined,
  );
  if (!outputs.some((output) => output?.pictures)) return write(outputs);
  // Pictures get the space that the rest leaves, so the file can be opened
  // again. The first ones that fit are kept.
  const rest = write(outputs.map((o) => o && { ...o, pictures: undefined }));
  let space = Math.min(
    mediaLimits.saved,
    MAX_FILE - new TextEncoder().encode(rest).length,
  );
  return write(
    outputs.map((output) =>
      output?.pictures
        ? {
            ...output,
            pictures: output.pictures.filter((picture) => {
              // Its title, size and punctuation take far less than 4 KiB.
              const size = picture.png.length + 4096;
              if (size > space) return false;
              space -= size;
              return true;
            }),
          }
        : output,
    ),
  );
}
function readOutput(o: Output): Output {
  if (!o || typeof o.text !== "string") throw Error(t("Invalid cell output."));
  return {
    text: o.text,
    series: readSeries(o.series),
    charts: o.charts && readCharts(o.charts),
    pictures: o.pictures && readPictures(o.pictures),
    stale: o.stale === true || undefined,
    error: o.error === true || undefined,
  };
}
export function decodeNotebook(source: string): {
  cells: Cell[];
  executionMode: ExecutionMode;
  language?: Language;
} {
  let data;
  try {
    data = JSON.parse(source);
  } catch {
    throw Error(t("This notebook file is not valid JSON."));
  }
  if (
    !data ||
    data.format !== "clover-c-notebook" ||
    data.version !== 1 ||
    !Array.isArray(data.cells) ||
    data.cells.length > 200
  )
    throw Error(t("Expected a CLOVER notebook (version 1, up to 200 cells)."));
  const { executionMode = "free" } = data;
  if (executionMode !== "free" && executionMode !== "top-to-bottom")
    throw Error(t("Unknown notebook execution mode."));
  const { language = "c" } = data;
  if (language !== "c" && language !== "c++")
    throw Error(t("This notebook is in a language that Clover doesn’t know."));
  const cells = data.cells.map((c: Cell, i: number) => {
    if (
      !c ||
      !["code", "markdown", "declarations"].includes(c.kind) ||
      typeof c.source !== "string"
    )
      throw Error(t("Invalid cell {number}.", { number: i + 1 }));
    return {
      ...cell(c.kind, c.source),
      output: c.output === undefined ? undefined : readOutput(c.output),
    };
  });
  return {
    executionMode,
    ...(language === "c++" && { language }),
    cells: cells.length ? cells : [cell()],
  };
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
    throw Error(t("Close the quote or escape in program arguments."));
  if (active) words.push(word);
  return words;
}
