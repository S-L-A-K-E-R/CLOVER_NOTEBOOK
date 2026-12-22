import {
  useRef,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import { isDamagedNotebook } from "../contents";
import {
  importPlan,
  readImport,
  type Destination,
  type ImportBatch,
} from "../imports";
import type { Doc, Workspace } from "../model";
import { err } from "../runtime/protocol";
import { backup, type Project, type Snapshot } from "../storage";
import { insertFile } from "../workspace";
import type { Dialog } from "./types";

function openedMessage(files: Doc[]) {
  const damaged = files.find(isDamagedNotebook);
  return damaged
    ? `${damaged.name} is not a valid notebook, so it opened as text`
    : `Opened ${files.length} file(s)`;
}

// Suggest a workspace name that no existing workspace uses.
function freeName(name: string, taken: Workspace[]) {
  const used = new Set(taken.map((w) => w.name.toLowerCase()));
  let next = name;
  for (let i = 2; used.has(next.toLowerCase()); i++)
    next = name.slice(0, 42) + " (" + i + ")";
  return next;
}

export function useImports({
  workspace,
  liveWorkspace,
  others,
  setWorkspace,
  setVersions,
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
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  setVersions: Dispatch<SetStateAction<Snapshot[]>>;
  busy: boolean;
  clearProblems: () => void;
  switchTo: (project: Project) => void;
  dialogOpen: boolean;
  showDialog: (dialog: Dialog) => void;
  closeDialog: () => void;
  hideOverlay: () => void;
  notify: (message: string) => void;
}) {
  const importing = useRef(false);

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
        const name = freeName(batch.name, [
          current,
          ...others.map((p) => p.workspace),
        ]);
        showDialog({ type: "import", batch: { ...batch, name } });
        return;
      }
      setWorkspace((old) => batch.files.reduce(insertFile, old));
      notify(openedMessage(batch.files));
      hideOverlay();
    } catch (e) {
      notify("Import failed · " + err(e));
    } finally {
      importing.current = false;
    }
  }
  function applyImport(batch: ImportBatch, destination: Destination) {
    if (busy) return;
    const { next, conflicts, blocking } = importPlan(
      workspace,
      batch,
      destination,
    );
    if (destination === "separate")
      return switchTo({ workspace: next, versions: [] });
    if (blocking) return;
    if (destination === "replace")
      setVersions((v) => conflicts.reduce(backup, v));
    setWorkspace(next);
    clearProblems();
    closeDialog();
    notify(openedMessage(batch.files));
    hideOverlay();
  }
  return { importFiles, applyImport };
}
