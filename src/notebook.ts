import { resolvePath } from "./paths.ts";
import { staleCell, type Cell, type Doc, type ExecutionMode } from "./model.ts";
import { t } from "./i18n/translate.ts";

// What the compiler calls the cells of a notebook, such as "cell-3.c".
export const cellFile = /^cell-(\d+)\.(?:c|cpp)$/;
/** The position of the cell that a message is about. */
export function cellIndex(file: string) {
  const match = cellFile.exec(file);
  return match ? Number(match[1]) - 1 : undefined;
}

// Capture the source as it ran. Never include a cell's mutable output or
// consult its current contents to reconstruct the value of a variable.
export type Step = Pick<Cell, "id" | "source" | "kind">;
export const MAX_STEPS = 512;

// First physical cell whose executable predecessors or own source changed.
// Markdown edits and changes to saved outputs have no effect on C state.
export function prefixEnd(cells: Cell[], steps: Step[]) {
  let n = 0;
  for (const [i, c] of cells.entries()) {
    if (c.kind === "markdown") continue;
    const step = steps[n++];
    if (step?.id !== c.id || step.kind !== c.kind || step.source !== c.source)
      return i;
  }
  return cells.length;
}

export function editedCells(file: Doc, next: Cell[]) {
  const before = file.cells ?? [];
  if (file.executionMode === "top-to-bottom") {
    const end = prefixEnd(
      next,
      before.filter((c) => c.kind !== "markdown"),
    );
    return next.map((c, i) => (i >= end ? staleCell(c) : c));
  }
  const byId = new Map(before.map((c) => [c.id, c]));
  return next.map((c) => {
    const old = byId.get(c.id);
    return old && old.source !== c.source ? staleCell(c) : c;
  });
}

export function planNotebook(
  cells: Cell[],
  selected?: number,
  history: Step[] = [],
  mode: ExecutionMode = "free",
) {
  if (
    selected !== undefined &&
    (!cells[selected] || cells[selected].kind === "markdown")
  )
    throw Error(t("Select a Code or Declarations cell to run."));
  const through = mode === "top-to-bottom";
  const previous = selected === undefined || through ? [] : history;
  const fresh = cells
    .filter(
      (c, i) =>
        c.kind !== "markdown" &&
        (selected === undefined || (through ? i <= selected : i === selected)),
    )
    .map(({ id, source, kind }) => ({ id, source, kind }));
  if (!fresh.length)
    throw Error(t("Select a Code or Declarations cell to run."));
  const steps = [...previous, ...fresh];
  if (
    steps.length > MAX_STEPS ||
    steps.reduce((n, c) => n + c.source.length, 0) > 8 * 1024 * 1024
  )
    throw Error(
      t("Notebook session full. Restart the session or use Run All."),
    );

  const positions = new Map(cells.map((c, i) => [c.id, i]));
  const indices = steps.map((step) => positions.get(step.id) ?? -1);
  const names = steps.map((step, i) => {
    const cell = cells[indices[i]];
    return cell?.source === step.source && cell.kind === step.kind
      ? `cell-${indices[i] + 1}.c`
      : `execution-${i + 1}.c`;
  });
  return {
    steps,
    indices,
    replay: previous.length,
    source: notebookSource(steps, names),
  };
}

function notebookSource(steps: Step[], names: string[]) {
  const prologue = [
    "#include <stdio.h>",
    '__attribute__((import_module("clover"), import_name("cell"))) void clover_cell(int);',
  ];
  const body = ["int main(int argc, char **argv) {", "(void)argc; (void)argv;"];
  // Use one definition per Declarations cell, in its original file-scope slot.
  const declarations = new Map<string, number>();
  const emitted = new Set<string>();
  steps.forEach((s, i) => {
    if (s.kind === "declarations") declarations.set(s.id, i);
  });
  const mark = (i: number) => `fflush(NULL); clover_cell(${i});`;
  let scopes = 0;
  for (const [i, c] of steps.entries()) {
    body.push(mark(i));
    if (c.kind === "declarations") {
      if (!emitted.has(c.id)) {
        const latest = declarations.get(c.id)!;
        prologue.push(`#line 1 "${names[latest]}"`, steps[latest].source);
        emitted.add(c.id);
      }
      continue;
    }
    const line = (n: number) => `#line ${n} "${names[i]}"`;
    const source = c.source.split("\n").map((s, j) => {
      if (!/^\s*#\s*include\s*[<"]/.test(s)) return s;
      prologue.push(line(j + 1), s);
      return "";
    });
    // Nest the *following* steps inside this scope. Assignments keep working
    // on the outer object, and a new declaration can shadow it legally in C.
    body.push("{", line(1), ...source);
    scopes++;
  }
  // A return or exit inside a cell skips this final boundary. Such a program
  // cannot be extended with another step and must not replace the session.
  return [
    ...prologue,
    ...body,
    "}".repeat(scopes),
    mark(steps.length),
    "return 0;",
    "}",
    "",
  ].join("\n");
}
export type Problem = {
  file: string;
  line: number;
  col: number;
  severity: "warning" | "error" | "note";
  message: string;
  hint?: string;
};
export function diagnostics(raw: string) {
  const text = raw
    .replace(/\x1b\[[\d;]*m/g, "")
    .split(/\r?\n/)
    .filter((s) => s.trim() && !/^\s*(>|done\.?$)/.test(s))
    .join("\n");
  const problems: Problem[] = [];
  for (const s of text.split("\n")) {
    const match = s.match(
      /^(.+?):(\d+):(\d+): (?:fatal )?(error|warning|note): (.*)$/,
    );
    if (match)
      problems.push({
        // Headers arrive as "./list.h" or "src/../include/list.h".
        file: resolvePath(match[1]),
        line: +match[2],
        col: +match[3],
        severity: match[4] as Problem["severity"],
        message: match[5],
      });
    else if (/^(?:wasm-ld: )?error: /i.test(s) && !s.includes("process exited"))
      problems.push({
        file: "",
        line: 0,
        col: 0,
        severity: "error",
        message: s,
      });
  }
  return { text, problems };
}
