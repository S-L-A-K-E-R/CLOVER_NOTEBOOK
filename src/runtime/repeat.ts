import type { Doc } from "../model.ts";

export const actions = {
  run: "Run",
  check: "Build",
  wasm: "Export",
  visualize: "Visualize",
  coverage: "Coverage",
  profile: "Profile",
};
export type Action = keyof typeof actions;
export type LastAction = {
  fileId: string;
  action: Action;
  cellId?: string;
  through: boolean;
};

// Only keep identities between builds. Source, file names, inputs and cell
// positions are resolved against the current workspace at click time.
export function resolveAction(last: LastAction, files: Doc[]) {
  const file = files.find((f) => f.id === last.fileId);
  if (!file || (!file.cells && !file.name.endsWith(".c"))) return;
  const index =
    last.cellId === undefined
      ? undefined
      : file.cells?.findIndex(
          (c) => c.id === last.cellId && c.kind !== "markdown",
        );
  if (last.cellId !== undefined && (index === undefined || index < 0)) return;
  const through = last.through || file.executionMode === "top-to-bottom";
  const suffix =
    index === undefined
      ? ""
      : (through ? " · through cell " : " · cell ") + (index + 1);
  const verb =
    last.action === "run" ? "Rerun" : actions[last.action] + " again ·";
  return {
    file:
      through && index !== undefined
        ? { ...file, executionMode: "top-to-bottom" as const }
        : file,
    index,
    label: verb + " " + file.name + suffix,
  };
}

export function alternativeTargets(last: LastAction, files: Doc[]) {
  const targets: { id: string; label: string; file: Doc; index?: number }[] =
    [];
  for (const file of files) {
    if (last.cellId) {
      file.cells?.forEach((cell, index) => {
        if (cell.kind !== "markdown")
          targets.push({
            id: cell.id,
            label: file.name + " · cell " + (index + 1),
            file,
            index,
          });
      });
    } else if (file.cells || file.name.endsWith(".c")) {
      targets.push({ id: file.id, label: file.name, file });
    }
  }
  return targets;
}
