import type { Dispatch, SetStateAction } from "react";
import { newDoc, unique, type Doc, type Workspace } from "../model";
import { basename, dirname, join } from "../paths";
import {
  addFolder,
  emptyWorkspace,
  fileNameProblem,
  folderProblem,
  freeWorkspaceName,
  insertFile,
  matchFolders,
  moveFiles,
  moveFilesProblem,
  renameFile,
  renameFolder,
  workspaceNameProblem,
} from "../workspace";
import type { Dialog, Entry, NamePurpose } from "./types";

const initialNames: Partial<Record<NamePurpose, string>> = {
  "New file": "untitled.c",
  "New notebook": "untitled.ccnb",
};

// Create, rename and move files and folders, and rename the workspace.
export function useNaming({
  workspace: w,
  setWorkspace,
  others,
  file,
  reveal,
  onPathsChange,
  showDialog,
  openWorkspace,
  onDone,
}: {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  others: Workspace[];
  file?: Doc;
  reveal: (path: string) => void;
  // Diagnostics and reports name files by path, so they go stale.
  onPathsChange: (file?: Doc) => void;
  showDialog: (dialog: Dialog) => void;
  // Shows a new workspace and keeps the current one among the others.
  openWorkspace: (workspace: Workspace) => void;
  onDone: () => void;
}) {
  // New items start next to the open file unless the request names a folder.
  function create(
    purpose: NamePurpose = "New file",
    target?: Doc,
    folder = file ? dirname(file.name) : "",
  ) {
    const suggested = initialNames[purpose];
    const name = target
      ? basename(target.name)
      : purpose === "Rename workspace"
        ? w.name
        : purpose === "New workspace"
          ? freeWorkspaceName(
              purpose,
              [w, ...others].map((other) => other.name),
            )
          : suggested
            ? basename(unique(join(folder, suggested), w.files, w.folders))
            : "";
    showDialog({ type: "name", purpose, name, target, folder });
  }

  // Returns the problem to show, or undefined once the change is made.
  function submitName(
    { purpose, target, folder = "" }: Extract<Dialog, { type: "name" }>,
    value: string,
    location: string,
    visual: boolean,
  ) {
    const name = value.trim();
    if (purpose === "Rename workspace") {
      const problem = workspaceNameProblem(name, others);
      if (problem) return problem;
      setWorkspace((old) => ({ ...old, name }));
    } else if (purpose === "New workspace") {
      const problem = workspaceNameProblem(name, [w, ...others]);
      if (problem) return problem;
      openWorkspace(emptyWorkspace(name));
      return;
    } else if (purpose === "Rename folder" || purpose === "New folder") {
      const from = purpose === "Rename folder" ? folder : undefined;
      const parent = from === undefined ? location : dirname(from);
      const path = matchFolders(join(parent, name), w);
      const problem = folderProblem(path, w, from);
      if (problem) return problem;
      if (from === undefined) setWorkspace((old) => addFolder(old, path));
      else {
        setWorkspace((old) => renameFolder(old, from, path));
        onPathsChange();
      }
      reveal(path);
    } else {
      const parent = target ? dirname(target.name) : location;
      const path = matchFolders(join(parent, name), w);
      const problem = fileNameProblem(path, w, target);
      if (problem) return problem;
      if (target) {
        setWorkspace((old) => renameFile(old, target.id, path));
        onPathsChange(target);
      } else {
        const doc = newDoc(path, visual ? "" : undefined);
        setWorkspace((old) => insertFile(old, doc));
        if (visual) {
          reveal(path);
          onDone();
          showDialog({ type: "code-map", unit: doc.id, edit: true });
          return;
        }
      }
      reveal(path);
    }
    onDone();
  }

  function moveEntry(entry: Entry, folder: string) {
    if ("folder" in entry) {
      const path = join(folder, basename(entry.folder));
      if (path !== entry.folder) {
        const problem = folderProblem(path, w, entry.folder);
        if (problem) return problem;
        setWorkspace((old) => renameFolder(old, entry.folder, path));
      }
    } else {
      const problem = moveFilesProblem(w, entry.files, folder);
      if (problem) return problem;
      setWorkspace((old) => moveFiles(old, entry.files, folder));
    }
    onPathsChange();
    // Any path inside the folder opens it.
    reveal(join(folder, "moved"));
  }

  return {
    create,
    submitName,
    moveEntry,
    renameFolder: (folder: string) =>
      showDialog({
        type: "name",
        purpose: "Rename folder",
        name: basename(folder),
        folder,
      }),
  };
}
