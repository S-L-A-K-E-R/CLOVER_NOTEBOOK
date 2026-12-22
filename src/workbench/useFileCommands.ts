import {
  useState,
  type Dispatch,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { newDoc, serialize, unique, type Doc, type Workspace } from "../model";
import { err } from "../runtime/protocol";
import { backup, historyLimit, type Snapshot } from "../storage";
import { download } from "../ui/common";
import type { useFileSelection } from "../ui/Sidebar";
import { deleteFiles, insertFile } from "../workspace";
import type { Dialog } from "./types";

// Copy, paste, duplicate, delete, snapshot and download, for one file or many.
export function useFileCommands({
  workspace,
  setWorkspace,
  setVersions,
  file,
  selection,
  sidebarRef,
  showDialog,
  hideOverlay,
  notify,
}: {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  setVersions: Dispatch<SetStateAction<Snapshot[]>>;
  file?: Doc;
  selection: ReturnType<typeof useFileSelection>;
  sidebarRef: RefObject<HTMLElement | null>;
  showDialog: (dialog: Dialog) => void;
  hideOverlay: () => void;
  notify: (message: string) => void;
}) {
  const [clipboard, setClipboard] = useState<Doc[]>([]);

  function snapshot(files: Doc[]) {
    if (files.length > historyLimit)
      return notify(
        `History holds up to ${historyLimit} files. Download a ZIP for larger selections.`,
      );
    setVersions((v) => files.reduce(backup, v));
    notify(
      files.length === 1
        ? "Snapshot saved in History"
        : `${files.length} snapshots saved in History`,
    );
  }
  function duplicate(files: Doc[]) {
    try {
      const copies: Doc[] = [];
      for (const f of files)
        copies.push(
          newDoc(unique(f.name, [...workspace.files, ...copies]), serialize(f)),
        );
      setWorkspace((old) => copies.reduce(insertFile, old));
      hideOverlay();
      return copies;
    } catch (e) {
      notify(err(e));
    }
  }
  function copyFiles(files: Doc[]) {
    // Capture contents now, even if the originals change or are deleted before paste.
    setClipboard(structuredClone(files));
    notify(
      files.length === 1
        ? "Copied " + files[0].name
        : `Copied ${files.length} files`,
    );
  }
  function pasteFiles() {
    if (!clipboard.length) return;
    const copies = duplicate(clipboard);
    if (!copies) return;
    selection.replace(copies);
    sidebarRef.current?.focus();
    notify(
      copies.length === 1
        ? "Pasted " + copies[0].name
        : `Pasted ${copies.length} files`,
    );
  }
  function requestDelete(files: Doc[]) {
    // The trigger row may be removed when the dialog closes.
    if (sidebarRef.current?.contains(document.activeElement))
      sidebarRef.current.focus();
    showDialog({ type: "delete", files });
  }
  function confirmDelete(files: Doc[]) {
    setVersions((v) => files.reduce(backup, v));
    setWorkspace((old) => deleteFiles(old, files));
    const removed = new Set(files.map((f) => f.id));
    if (selection.files.some((f) => removed.has(f.id)))
      selection.replace(selection.files.filter((f) => !removed.has(f.id)));
  }
  function exportFile(f = file) {
    if (!f) return;
    download(f.name, serialize(f));
    notify("Downloaded " + f.name);
  }
  async function exportZip(files: Doc[], name: string) {
    try {
      const { zipSync, strToU8 } = await import("fflate");
      download(
        name + ".zip",
        zipSync(
          Object.fromEntries(files.map((f) => [f.name, strToU8(serialize(f))])),
        ),
      );
    } catch (e) {
      notify(err(e));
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
    if (mod && key === "v" && clipboard.length) {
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
    canPaste: clipboard.length > 0,
    snapshot,
    duplicate,
    copyFiles,
    pasteFiles,
    requestDelete,
    confirmDelete,
    exportFile,
    exportZip,
    downloadFiles,
    onFileKey,
  };
}
