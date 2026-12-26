import { isSource } from "../language.ts";
import type { Doc } from "../model.ts";
import { msg, t } from "../i18n/translate.ts";

export const actions = {
  run: msg("Run"),
  debug: msg("Debug"),
  check: msg("Build"),
  wasm: msg("Export"),
  visualize: msg("Visualize"),
  coverage: msg("Coverage"),
  profile: msg("Profile"),
};
export type Action = keyof typeof actions;
export const cellLabel = (index: number, through = false) =>
  through
    ? t("through cell {number}", { number: index + 1 })
    : t("cell {number}", { number: index + 1 });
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
  if (!file || (!file.cells && !isSource(file.name))) return;
  const index =
    last.cellId === undefined
      ? undefined
      : file.cells?.findIndex(
          (c) => c.id === last.cellId && c.kind !== "markdown",
        );
  if (last.cellId !== undefined && (index === undefined || index < 0)) return;
  const through = last.through || file.executionMode === "top-to-bottom";
  const again =
    last.action === "run"
      ? t("Rerun {file}", { file: file.name })
      : t("{action} again · {file}", {
          action: t(actions[last.action]),
          file: file.name,
        });
  return {
    file:
      through && index !== undefined
        ? { ...file, executionMode: "top-to-bottom" as const }
        : file,
    index,
    label:
      index === undefined ? again : again + " · " + cellLabel(index, through),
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
            label: file.name + " · " + cellLabel(index),
            file,
            index,
          });
      });
    } else if (file.cells || isSource(file.name)) {
      targets.push({ id: file.id, label: file.name, file });
    }
  }
  return targets;
}
