import { useRef, useState, type DragEvent, type MouseEvent } from "react";
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Folder,
  FolderOpen,
  Folders,
  MoreHorizontal,
} from "lucide-react";
import type { Doc, Workspace } from "../model";
import type { TreeRow } from "../explorer";
import { basename, dirname, isInside } from "../paths";
import { FileIcon, IconButton } from "./common";
import { Fold } from "./Fold";
import { Rearrange } from "./Rearrange";
import type { useFileSelection, useFileTree } from "./useFileTree";
import { VisibleRows } from "./VisibleRows";
import "./tree.css";
import { t } from "../i18n/translate";

type Dragged = { files: Doc[] } | { folder: string };
export type ExplorerCommands = {
  workspaceMenu: (e: MouseEvent) => void;
  folderMenu: (e: MouseEvent, folder: string) => void;
  renameFile: (file: Doc) => void;
  renameFolder: (folder: string) => void;
  move: (entry: Dragged, folder: string) => void;
};

const rowKey = (row: TreeRow) =>
  row.type === "folder" ? row.path + "/" : row.doc.id;
const indent = (depth: number) => ({ "--depth": depth }) as React.CSSProperties;
const rowText = (row: TreeRow) => ({
  text: basename(row.type === "folder" ? row.path : row.doc.name),
  // As in tree.css.
  indent: row.depth * 14,
});

export function FileTree({
  workspace: w,
  tree,
  selection,
  commands: c,
  open,
  fileMenu,
  paste,
  switchWorkspace,
  renameWorkspace,
}: {
  workspace: Workspace;
  tree: ReturnType<typeof useFileTree>;
  selection: ReturnType<typeof useFileSelection>;
  commands: ExplorerCommands;
  open: (file: Doc) => void;
  fileMenu: (e: MouseEvent, files: Doc[]) => void;
  paste?: () => void;
  switchWorkspace?: () => void;
  renameWorkspace: () => void;
}) {
  const { checked, toggle, selecting } = selection;
  const dragged = useRef<Dragged | null>(null);
  // The folder under the pointer during a drag. "" is the workspace root.
  const [target, setTarget] = useState<string>();
  const group = (f: Doc) => (checked.has(f.id) ? selection.files : [f]);

  function drag(e: DragEvent, entry: Dragged) {
    dragged.current = entry;
    e.dataTransfer.effectAllowed = "move";
    // Firefox starts a drag only when it carries data.
    e.dataTransfer.setData("text/plain", "");
  }
  const canDrop = (folder: string) => {
    const entry = dragged.current;
    if (!entry) return false;
    if ("files" in entry)
      return entry.files.some((f) => dirname(f.name) !== folder);
    return (
      dirname(entry.folder) !== folder &&
      entry.folder !== folder &&
      !isInside(folder, entry.folder)
    );
  };
  // Files dragged from the computer keep going to the window's own handler.
  const dropInto = (folder: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragged.current) return;
      e.stopPropagation();
      setTarget(canDrop(folder) ? folder : undefined);
      if (canDrop(folder)) e.preventDefault();
    },
    onDrop: (e: DragEvent) => {
      if (!dragged.current) return;
      e.preventDefault();
      e.stopPropagation();
      if (canDrop(folder)) c.move(dragged.current, folder);
      endDrag();
    },
  });
  function endDrag() {
    dragged.current = null;
    setTarget(undefined);
  }

  return (
    <>
      <div
        className={target === "" ? "tree-root drop-target" : "tree-root"}
        onContextMenu={c.workspaceMenu}
        {...dropInto("")}
      >
        <button
          title={w.name}
          onClick={() => tree.setOpen(!tree.open)}
          aria-expanded={tree.open}
        >
          {tree.open ? <ChevronDown /> : <ChevronRight />}
          <Folder />
          <span>{w.name}</span>
        </button>
        {paste && (
          <IconButton
            label={t("Paste files")}
            textLabel={t("Paste")}
            onClick={paste}
          >
            <ClipboardPaste />
          </IconButton>
        )}
        {switchWorkspace && (
          <IconButton
            label={t("Switch workspace")}
            textLabel={t("Switch")}
            onClick={switchWorkspace}
          >
            <Folders />
          </IconButton>
        )}
        <IconButton
          label={t("Rename workspace")}
          textLabel={t("Rename")}
          onClick={renameWorkspace}
        >
          <MoreHorizontal />
        </IconButton>
      </div>
      <div
        className={selecting ? "files-scroll selecting" : "files-scroll"}
        onContextMenu={c.workspaceMenu}
        onDragEnd={endDrag}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setTarget(undefined);
        }}
        {...dropInto("")}
      >
        <Fold open={tree.open}>
          <Rearrange
            className="file-list"
            order={tree.rows.map(rowKey).join("\n")}
          >
            <VisibleRows rows={tree.rows} rowKey={rowKey} rowText={rowText}>
              {(row) => {
                if (row.type === "folder") {
                  const { path } = row;
                  const name = basename(path);
                  return (
                    <div
                      data-item={rowKey(row)}
                      className={
                        target === path
                          ? "folder-row drop-target"
                          : "folder-row"
                      }
                      style={indent(row.depth)}
                      draggable
                      onDragStart={(e) => drag(e, { folder: path })}
                      onContextMenu={(e) => c.folderMenu(e, path)}
                      {...dropInto(path)}
                    >
                      <button
                        className="file-name"
                        title={path}
                        aria-expanded={row.open}
                        onClick={() => tree.setFolder(path, !row.open)}
                        onKeyDown={(e) => {
                          if (e.key === "F2") c.renameFolder(path);
                          else if (e.key === "ArrowRight")
                            tree.setFolder(path, true);
                          else if (e.key === "ArrowLeft")
                            tree.setFolder(path, false);
                          else return;
                          e.preventDefault();
                        }}
                      >
                        <span className="folder-arrow">
                          {row.open ? <ChevronDown /> : <ChevronRight />}
                        </span>
                        {row.open ? <FolderOpen /> : <Folder />}
                        <span>{name}</span>
                      </button>
                      <IconButton
                        label={t("Options for {path}", { path })}
                        textLabel={t("More")}
                        onClick={(e) => c.folderMenu(e, path)}
                      >
                        <MoreHorizontal />
                      </IconButton>
                    </div>
                  );
                }
                const f = row.doc;
                return (
                  <div
                    data-item={rowKey(row)}
                    className={
                      "file-row " + (w.active === f.id ? "current" : "")
                    }
                    style={indent(row.depth)}
                    draggable
                    onDragStart={(e) => drag(e, { files: group(f) })}
                    onContextMenu={(e) => fileMenu(e, group(f))}
                    {...dropInto(dirname(f.name))}
                  >
                    <label
                      className="file-check"
                      title={t("Select file · Shift+click for a range")}
                    >
                      <input
                        type="checkbox"
                        aria-label={t("Select {name}", { name: f.name })}
                        checked={checked.has(f.id)}
                        onChange={(e) =>
                          toggle(f.id, (e.nativeEvent as PointerEvent).shiftKey)
                        }
                      />
                    </label>
                    <button
                      className="file-name"
                      title={f.name}
                      onClick={(e) => {
                        if (e.shiftKey || e.ctrlKey || e.metaKey)
                          toggle(f.id, e.shiftKey);
                        else open(f);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "F2") return;
                        e.preventDefault();
                        c.renameFile(f);
                      }}
                    >
                      <FileIcon name={f.name} />
                      <span>{basename(f.name)}</span>
                    </button>
                    <IconButton
                      label={t("Options for {name}", { name: f.name })}
                      textLabel={t("More")}
                      onClick={(e) => fileMenu(e, group(f))}
                    >
                      <MoreHorizontal />
                    </IconButton>
                  </div>
                );
              }}
            </VisibleRows>
          </Rearrange>
        </Fold>
      </div>
    </>
  );
}
