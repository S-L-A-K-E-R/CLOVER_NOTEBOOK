import type { Doc } from "../model.ts";
import { planNotebook, type Step } from "../notebook.ts";

// Clang wants a physical line and a UTF-8 byte column, even after #line.
// Mark the live cell before wrapping so includes, nested scopes and
// Declarations are projected exactly as they are for a real build.
export function completionSource(
  file: Doc,
  index: number,
  source: string,
  offset: number,
  history?: Step[],
) {
  let code = source;
  if (file.cells) {
    const cell = file.cells[index];
    const marker = `/*clover-caret-${crypto.randomUUID()}*/`;
    const cells = file.cells.with(index, {
      ...cell,
      source: source.slice(0, offset) + marker + source.slice(offset),
    });
    // While drafting, preceding cells provide context even before Run All.
    // Once a Free session exists also include executed out-of-order cells.
    const steps =
      file.executionMode !== "top-to-bottom" && history?.length ? history : [];
    const executed = new Set(steps.map((s) => s.id));
    const earlier = cells
      .slice(0, index)
      .filter((c) => c.kind !== "markdown" && !executed.has(c.id));
    code = planNotebook(
      cells,
      index,
      [...earlier, ...steps],
      file.executionMode,
    ).source;
    offset = code.indexOf(marker);
    if (offset < 0) throw Error("No cursor in generated source");
    code = code.replace(marker, "");
  }
  const prefix = code.slice(0, offset);
  const line = prefix.split("\n").length;
  const column =
    1 +
    new TextEncoder().encode(prefix.slice(prefix.lastIndexOf("\n") + 1)).length;
  return { code, line, column };
}

export type Suggest = (source: string, offset: number) => Promise<string>;

// The same API provides field types and callable signatures on Ctrl+Space.
// Keep insertions to bare identifiers, including function-pointer fields.
export function clangOptions(output: string, members: boolean) {
  const seen = new Set<string>();
  const options = [];
  for (const row of output.split("\n")) {
    const match = /^COMPLETION: ([A-Za-z_]\w*) : \[#(.+?)#\](.*)$/.exec(row);
    if (!match) continue;
    const [, label, kind, display] = match;
    if (seen.has(label) || (!members && label.startsWith("__"))) continue;
    seen.add(label);
    const callable = !members && display.startsWith(label + "(");
    options.push({
      label,
      type: members ? "property" : callable ? "function" : "variable",
      detail: kind,
      info: callable
        ? kind + " " + display.replace(/<#|#>|\{#|#\}/g, "")
        : undefined,
      boost: 5,
    });
  }
  return options;
}
