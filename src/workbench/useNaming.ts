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
import {
  applyUpdates,
  pathUpdates,
  type MovedFolder,
} from "../references/update";
import type { Cause } from "../history";
import type { Notify } from "../notice";
import type { Dialog, Entry, NamePurpose } from "./types";
import { plural, t } from "../i18n/translate.ts";

type NameRequest = Extract<Dialog, { type: "name" }>;
// A rename or a move. Moving a folder also changes the paths that name only it.
type PathChange = {
  change: (w: Workspace) => Workspace;
  folder?: MovedFolder;
};

const initialNames: Partial<Record<NamePurpose, string>> = {
  "New file": "untitled.c",
  "New C++ file": "untitled.cpp",
};

// Create, rename and move files and folders, and rename the workspace.
export function useNaming({
  language,
  workspace: w,
  setWorkspace,
  because,
  notify,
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
  // A setWorkspace that tells History why files change.
  because: (cause: Cause) => Dispatch<SetStateAction<Workspace>>;
  notify: Notify;
  others: Workspace[];
  file?: Doc;
  reveal: (path: string) => void;
  // Keeps a folder open in the Explorer when its path changes.
  moveFolder: (from: string, to: string) => void;
  // Diagnostics and reports name files by path, so they go stale.
  onPathsChange: (changed: Doc[]) => void;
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

  function renamed({ target, folder = "" }: NameRequest, value: string) {
    const from = target?.name ?? folder;
    const path = matchFolders(join(dirname(from), value.trim()), w);
    const problem = target
      ? fileNameProblem(path, w, target)
      : folderProblem(path, w, from);
    const change: PathChange = target
      ? { change: (old) => renameFile(old, target.id, path) }
      : {
          change: (old) => renameFolder(old, from, path),
          folder: { from, to: path },
        };
    return { path, problem, ...change };
  }

  function moved(entry: Entry, to: string) {
    if ("folder" in entry) {
      const from = entry.folder;
      const path = join(to, basename(from));
      return {
        problem: path === from ? undefined : folderProblem(path, w, from),
        change: (old: Workspace) => renameFolder(old, from, path),
        folder: { from, to: path },
      };
    }
    return {
      problem: moveFilesProblem(w, entry.files, to),
      change: (old: Workspace) => moveFiles(old, entry.files, to),
    };
  }

  // The places in other files that name what moves.
  const updatesOf = ({ change, folder }: PathChange) =>
    pathUpdates(w, change(w), folder);

  function changePaths(
    { change, folder }: PathChange,
    detail: string,
    skipped?: ReadonlySet<string>,
  ) {
    const done = updatesOf({ change, folder }).filter(
      ({ key, text }) => text !== undefined && !skipped?.has(key),
    );
    const edited = [...new Set(done.map(({ doc }) => doc))];
    if (done.length) {
      // A run may have changed files since, so read them as they are then.
      because({ kind: "paths", detail })((old) => {
        const next = change(old);
        return applyUpdates(next, pathUpdates(old, next, folder), skipped);
      });
      notify(
        plural(
          done.length,
          "Updated {count} path in {files}",
          "Updated {count} paths in {files}",
          {
            files:
              edited.length === 1
                ? basename(edited[0].name)
                : plural(edited.length, "{count} file", "{count} files"),
          },
        ),
      );
    } else setWorkspace(change);
    if (folder) moveFolder(folder.from, folder.to);
    return edited;
  }

  // Returns the problem to show, or undefined once the change is made.
  function submitName(
    request: NameRequest,
    value: string,
    location: string,
    skipped?: ReadonlySet<string>,
  ) {
    const { purpose, target, folder = "" } = request;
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
    } else if (purpose === "Rename folder" || purpose === "Rename file") {
      const { path, problem, ...change } = renamed(request, value);
      if (problem) return problem;
      const from = basename(target?.name ?? folder);
      const detail = `${from} → ${basename(path)}`;
      const edited = changePaths(change, detail, skipped);
      onPathsChange(target ? [target, ...edited] : edited);
      reveal(path);
    } else {
      const path = matchFolders(join(location, name), w);
      const problem =
        purpose === "New folder"
          ? folderProblem(path, w)
          : fileNameProblem(path, w);
      if (problem) return problem;
      if (purpose === "New folder") setWorkspace((old) => addFolder(old, path));
      else {
        const doc = newDoc(path);
        setWorkspace((old) => insertFile(old, doc));
        created = doc;
      }
      reveal(path);
    }
    onDone(created);
  }

  function renameToCpp(target: Doc) {
    const name = cppName(w, target);
    const edited = changePaths(
      { change: (old) => renameFile(old, target.id, cppName(old, target)) },
      `${basename(target.name)} → ${basename(name)}`,
    );
    onPathsChange([target, ...edited]);
    reveal(name);
  }

  function moveEntry(
    entry: Entry,
    folder: string,
    skipped?: ReadonlySet<string>,
  ) {
    const { problem, ...change } = moved(entry, folder);
    if (problem) return problem;
    if ("files" in entry || dirname(entry.folder) !== folder) {
      const name =
        "folder" in entry
          ? basename(entry.folder)
          : entry.files.length === 1
            ? basename(entry.files[0].name)
            : plural(entry.files.length, "{count} file", "{count} files");
      onPathsChange(
        changePaths(change, `${name} → ${folder || w.name}`, skipped),
      );
    }
    // Any path inside the folder opens it.
    reveal(join(folder, "moved"));
  }

  return {
    create,
    submitName,
    moveEntry,
    // What a rename or a move would change in other files.
    nameUpdates(request: NameRequest, value: string) {
      const { problem, path, ...change } = renamed(request, value);
      const same = path === (request.target?.name ?? request.folder);
      return problem || same ? [] : updatesOf(change);
    },
    moveUpdates(entry: Entry, folder: string) {
      const { problem, ...change } = moved(entry, folder);
      return problem ? [] : updatesOf(change);
    },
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
