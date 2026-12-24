import { useRef, type RefObject } from "react";
import { isDamagedNotebook } from "../contents";
import {
  importPlan,
  readImport,
  type Destination,
  type ImportBatch,
} from "../imports";
import type { Doc, Workspace } from "../model";
import { err } from "../runtime/protocol";
import type { Project } from "../storage";
import { freeWorkspaceName, insertFile } from "../workspace";
import type { Dialog } from "./types";
import type { History } from "./useHistory";
import type { Notify } from "../notice";
import { plural, t } from "../i18n/translate.ts";

function openedMessage(files: Doc[]) {
  const damaged = files.find(isDamagedNotebook);
  return damaged
    ? t("{name} is not a valid notebook, so it opened as text", {
        name: damaged.name,
      })
    : plural(files.length, "Opened {count} file", "Opened {count} files");
}

export function useImports({
  workspace,
  liveWorkspace,
  others,
  history,
  busy,
  clearProblems,
  switchTo,
  dialogOpen,
  showDialog,
  closeDialog,
  hideOverlay,
  notify,
}: {
  workspace: Workspace;
  // Reading files is asynchronous, so compare them with the latest workspace.
  liveWorkspace: RefObject<Workspace>;
  others: Project[];
  history: History;
  busy: boolean;
  clearProblems: () => void;
  switchTo: (project: Project) => void;
  dialogOpen: boolean;
  showDialog: (dialog: Dialog) => void;
  closeDialog: () => void;
  hideOverlay: () => void;
  notify: Notify;
}) {
  const importing = useRef(false);
  const change = history.because({ kind: "imported" });

  async function importFiles(input: File[]) {
    if (!input.length || dialogOpen || importing.current) return;
    importing.current = true;
    try {
      const batch = await readImport(input);
      const current = liveWorkspace.current;
      const { files, conflicts, repeated, blocking } = importPlan(
        current,
        batch,
        "both",
      );
      if (
        batch.archive ||
        batch.skipped.length ||
        conflicts.length ||
        repeated ||
        blocking ||
        files.some((f, i) => f.name !== batch.files[i].name)
      ) {
        const name = freeWorkspaceName(batch.name, [
          current.name,
          ...others.map((p) => p.workspace.name),
        ]);
        showDialog({ type: "import", batch: { ...batch, name } });
        return;
      }
      change((old) => batch.files.reduce(insertFile, old));
      notify(openedMessage(batch.files));
      hideOverlay();
    } catch (e) {
      notify(t("Import failed · {problem}", { problem: err(e) }), "error");
    } finally {
      importing.current = false;
    }
  }
  function applyImport(batch: ImportBatch, destination: Destination) {
    if (busy) return;
    const { next, blocking } = importPlan(workspace, batch, destination);
    if (destination === "separate")
      return switchTo({ workspace: next, versions: [] });
    if (blocking) return;
    change(next);
    clearProblems();
    closeDialog();
    notify(openedMessage(batch.files));
    hideOverlay();
  }
  return { importFiles, applyImport };
}
