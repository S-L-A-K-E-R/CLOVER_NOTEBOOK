import type { Dispatch, SetStateAction } from "react";
import { newDoc, unique, type Doc, type Workspace } from "../model";
import { notebookName, type Language } from "../language";
import { basename, dirname, join } from "../paths";
import {
  addFolder,
  cppName,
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
import { t } from "../i18n/translate.ts";

const initialNames: Partial<Record<NamePurpose, string>> = {
  "New file": "untitled.c",
  "New C++ file": "untitled.cpp",
};

// Create, rename and move files and folders, and rename the workspace.
export function useNaming({
  language,
  workspace: w,
  setWorkspace,
  others,
  file,
  reveal,
  moveFolder,
  onPathsChange,
  showDialog,
  openWorkspace,
  onDone,
}: {
  language: Language;
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  others: Workspace[];
  file?: Doc;
  reveal: (path: string) => void;
  // Keeps a folder open in the Explorer when its path changes.
  moveFolder: (from: string, to: string) => void;
  // Diagnostics and reports name files by path, so they go stale.
  onPathsChange: (file?: Doc) => void;
  showDialog: (dialog: Dialog) => void;
  // Shows a new workspace and keeps the current one among the others.
  openWorkspace: (workspace: Workspace) => void;
  /** With the new file, if there is one. */
  onDone: (created?: Doc) => void;
}) {
  // New items start next to the open file unless the request names a folder.
  function create(
    purpose: NamePurpose = "New file",
    target?: Doc,
    folder = file ? dirname(file.name) : "",
  ) {
    const suggested =
      purpose === "New notebook"
        ? notebookName("untitled.ccnb", language)
        : initialNames[
            purpose === "New file" && language === "c++"
              ? "New C++ file"
              : purpose
          ];
    const name = target
      ? basename(target.name)
      : purpose === "Rename workspace"
        ? w.name
        : purpose === "New workspace"
          ? freeWorkspaceName(
              t("New workspace"),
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
  ) {
    const name = value.trim();
    let created: Doc | undefined;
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
        moveFolder(from, path);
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
        const doc = newDoc(path);
        setWorkspace((old) => insertFile(old, doc));
        created = doc;
      }
      reveal(path);
    }
    onDone(created);
  }

  function renameToCpp(target: Doc) {
    setWorkspace((old) => renameFile(old, target.id, cppName(old, target)));
    onPathsChange(target);
    reveal(cppName(w, target));
  }

  function moveEntry(entry: Entry, folder: string) {
    if ("folder" in entry) {
      const path = join(folder, basename(entry.folder));
      if (path !== entry.folder) {
        const problem = folderProblem(path, w, entry.folder);
        if (problem) return problem;
        setWorkspace((old) => renameFolder(old, entry.folder, path));
        moveFolder(entry.folder, path);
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
    renameToCpp,
    renameFolder: (folder: string) =>
      showDialog({
        type: "name",
        purpose: "Rename folder",
        name: basename(folder),
        folder,
      }),
  };
}
