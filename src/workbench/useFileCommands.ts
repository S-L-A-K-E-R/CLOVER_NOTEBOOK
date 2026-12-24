import {
  useState,
  type Dispatch,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { copyDoc, fileBytes } from "../contents";
import {
  goBack as earlierVersion,
  historyLimit,
  sameContents,
  stepTarget,
  type Cause,
  type HistoryStep,
} from "../history";
import { allFolders, unique, type Doc, type Workspace } from "../model";
import { basename, dirname, isInside, join } from "../paths";
import { err } from "../runtime/protocol";
import { download } from "../ui/common";
import type { useFileSelection } from "../ui/useFileTree";
import {
  copyFolder as withFolderCopy,
  deleteFiles,
  deleteFolder,
  filesInside,
  insertFile,
} from "../workspace";
import type { Dialog } from "./types";
import type { History } from "./useHistory";
import type { Notify } from "../notice";
import { plural, t } from "../i18n/translate.ts";

type Clipboard =
  | { files: Doc[] }
  | { folder: string; source: Pick<Workspace, "files" | "folders"> };

// Copy, paste, duplicate, delete, snapshot, go back and download, for files and
// folders.
export function useFileCommands({
  workspace,
  setWorkspace,
  history,
  patchFile,
  open,
  file,
  selection,
  sidebarRef,
  reveal,
  showDialog,
  hideOverlay,
  notify,
}: {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  history: History;
  patchFile: (id: string, patch: (current: Doc) => Doc, cause?: Cause) => void;
  open: (location: { doc: Doc }) => void;
  file?: Doc;
  selection: ReturnType<typeof useFileSelection>;
  sidebarRef: RefObject<HTMLElement | null>;
  reveal: (path: string) => void;
  showDialog: (dialog: Dialog) => void;
  hideOverlay: () => void;
  notify: Notify;
}) {
  const [clipboard, setClipboard] = useState<Clipboard>();

  function snapshot(files: Doc[]) {
    if (files.length > historyLimit)
      return notify(
        t(
          "History holds up to {historyLimit} files. Download a ZIP for larger selections.",
          { historyLimit },
        ),
        "hint",
      );
    history.snapshot(files);
    notify(
      files.length === 1
        ? t("Snapshot saved in History")
        : plural(
            files.length,
            "{count} snapshot saved in History",
            "{count} snapshots saved in History",
          ),
    );
  }
  // Going back changes a file in place. The version it had stays in History.
  function goBack(step: HistoryStep) {
    history.flush();
    const target = stepTarget(workspace.files, step);
    if (!target) {
      const { id, name, executionMode } = step.file;
      const free = unique(name, workspace.files, workspace.folders);
      const restored = earlierVersion(
        { id, name: free, source: "", executionMode },
        step,
      );
      history.because({ kind: "restored", back: step.when })((old) =>
        insertFile(old, restored),
      );
      notify(t("Restored {name}", { name: free }));
    } else if (sameContents(target, step.file)) {
      open({ doc: target });
      notify(
        t("{name} already looks like this", { name: target.name }),
        "hint",
      );
    } else {
      open({ doc: target });
      patchFile(target.id, (now) => earlierVersion(now, step), {
        kind: "restored",
        back: step.when,
      });
      notify(t("Restored {name}", { name: target.name }));
    }
    hideOverlay();
  }
  // Copies stay beside their originals unless another folder is given.
  function duplicate(files: Doc[], folder?: string) {
    try {
      const copies: Doc[] = [];
      for (const f of files)
        copies.push(
          copyDoc(
            f,
            unique(
              folder === undefined ? f.name : join(folder, basename(f.name)),
              [...workspace.files, ...copies],
              workspace.folders,
            ),
          ),
        );
      history.because({ kind: "copied" })((old) =>
        copies.reduce(insertFile, old),
      );
      hideOverlay();
      return copies;
    } catch (e) {
      notify(err(e), "error");
    }
  }
  function copyFiles(files: Doc[]) {
    // Capture contents now, even if the originals change or are deleted before paste.
    setClipboard({ files: structuredClone(files) });
    notify(
      files.length === 1
        ? t("Copied {name}", { name: files[0].name })
        : plural(files.length, "Copied {count} file", "Copied {count} files"),
    );
  }
  function copyFolder(folder: string) {
    const { files, folders } = workspace;
    setClipboard({ folder, source: structuredClone({ files, folders }) });
    notify(t("Copied {name}", { name: folder }));
  }
  function addFolderCopy(
    source: Pick<Workspace, "files" | "folders">,
    folder: string,
    parent: string,
  ) {
    try {
      const { add, target } = withFolderCopy(workspace, source, folder, parent);
      history.because({ kind: "copied" })(add);
      reveal(target);
      notify(t("Added {name}", { name: target }));
    } catch (e) {
      notify(err(e), "error");
    }
  }
  function pasteFiles(into?: string) {
    if (!clipboard) return;
    if ("folder" in clipboard)
      return addFolderCopy(
        clipboard.source,
        clipboard.folder,
        into ?? dirname(clipboard.folder),
      );
    const copies = duplicate(clipboard.files, into);
    if (!copies) return;
    selection.replace(copies);
    sidebarRef.current?.focus();
    notify(
      copies.length === 1
        ? t("Pasted {name}", { name: copies[0].name })
        : plural(copies.length, "Pasted {count} file", "Pasted {count} files"),
    );
  }
  function requestDelete(files: Doc[]) {
    // The trigger row may be removed when the dialog closes.
    if (sidebarRef.current?.contains(document.activeElement))
      sidebarRef.current.focus();
    showDialog({ type: "delete", files });
  }
  function requestDeleteFolder(folder: string) {
    showDialog({
      type: "delete",
      files: filesInside(workspace, folder),
      folder,
    });
  }
  function confirmDelete(requested: Doc[], folder?: string) {
    // A run can add output while the dialog is open. Delete what exists now.
    const ids = new Set(requested.map((f) => f.id));
    const files =
      folder === undefined
        ? workspace.files.filter((f) => ids.has(f.id))
        : filesInside(workspace, folder);
    setWorkspace((old) =>
      folder === undefined
        ? deleteFiles(old, files)
        : deleteFolder(old, folder),
    );
    const removed = new Set(files.map((f) => f.id));
    if (selection.files.some((f) => removed.has(f.id)))
      selection.replace(selection.files.filter((f) => !removed.has(f.id)));
  }
  function exportFile(f = file) {
    if (!f) return;
    download(basename(f.name), fileBytes(f));
    notify(t("Downloaded {name}", { name: basename(f.name) }));
  }
  // Archive paths are relative to `root`. Folders without files get an entry.
  async function exportZip(
    files: Doc[],
    name: string,
    folders: string[] = [],
    root = "",
  ) {
    const inArchive = (path: string) => path.slice(root ? root.length + 1 : 0);
    const empty = folders.filter(
      (folder) =>
        ![...files.map((f) => f.name), ...folders].some((path) =>
          isInside(path, folder),
        ),
    );
    try {
      const { zipSync } = await import("fflate");
      download(
        name + ".zip",
        zipSync(
          Object.fromEntries([
            ...empty.map((folder) => [
              inArchive(folder) + "/",
              new Uint8Array(),
            ]),
            ...files.map((f) => [inArchive(f.name), fileBytes(f)]),
          ]),
        ),
      );
    } catch (e) {
      notify(err(e), "error");
    }
  }
  const exportWorkspace = () =>
    void exportZip(workspace.files, workspace.name, allFolders(workspace));
  function downloadFolder(folder: string) {
    void exportZip(
      filesInside(workspace, folder),
      basename(folder),
      allFolders(workspace).filter(
        (path) => path === folder || isInside(path, folder),
      ),
      dirname(folder),
    );
  }
  async function copyPath(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      notify(t("Copied {path}", { path }));
    } catch {
      notify(
        t("Clipboard unavailable. Allow clipboard access and try again."),
        "error",
      );
    }
  }
  function downloadFiles(files: Doc[]) {
    if (files.length > 1) void exportZip(files, workspace.name + "-selection");
    else exportFile(files[0]);
  }
  function onFileKey(e: KeyboardEvent) {
    const files = selection.files;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (mod && key === "v" && clipboard) {
      if (!e.repeat) pasteFiles();
    } else if (!files.length) return;
    else if (!mod && key === "delete") requestDelete(files);
    else if (mod && key === "c") copyFiles(files);
    else if (mod && key === "d") {
      if (!e.repeat) duplicate(files);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  return {
    canPaste: !!clipboard,
    snapshot,
    goBack,
    duplicate,
    copyFiles,
    copyFolder,
    duplicateFolder: (folder: string) =>
      addFolderCopy(workspace, folder, dirname(folder)),
    downloadFolder,
    copyPath,
    pasteFiles,
    requestDelete,
    requestDeleteFolder,
    confirmDelete,
    exportFile,
    exportWorkspace,
    downloadFiles,
    onFileKey,
  };
}
