import { TodoExplorer } from "./TodoExplorer";
import { useLayoutEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus2,
  FolderPlus,
  ListChecks,
  FolderOpen,
  PanelLeftClose,
  X,
} from "lucide-react";
import type { OutlineHeading } from "../editor/outline";
import type { Language } from "../language";
import type { Doc, Workspace } from "../model";
import { forward } from "./direction";
import { Libraries } from "./Libraries";
import type { UserLibraryCommands } from "./UserLibraries";
import { IconButton } from "./common";
import { FileTree, type ExplorerCommands } from "./FileTree";
import { HistoryPanel, type HistoryCommands } from "./History";
import { Outline } from "./Outline";
import { easeWidth, sidebarMotion } from "./motion";
import type { useFileSelection, useFileTree } from "./useFileTree";
import { fitWidth, setPanelWidth } from "./fitWidth";
import "./fitWidth.css";
import { plural, t } from "../i18n/translate";
export type Side =
  | "Explorer"
  | "Search"
  | "GitHub"
  | "Commit"
  | "Libraries"
  | "History"
  | "TODO Explorer"
  | "Variables"
  | "Debugger";
export type Location = {
  doc: Doc;
  cell?: string;
  line?: number;
  col?: number;
  len?: number;
  // The heading on this line, for a Markdown file that is shown as a page.
  heading?: OutlineHeading;
};
type Props = {
  side: Side;
  children?: React.ReactNode;
  workspace: Workspace;
  file?: Doc;
  history: HistoryCommands;
  narrow: boolean;
  close: () => void;
  open: (l: Location) => void;
  create: () => void;
  createFolder: () => void;
  tree: ReturnType<typeof useFileTree>;
  explorer: ExplorerCommands;
  importFiles: () => void;
  fileMenu: (e: React.MouseEvent, files: Doc[]) => void;
  paste?: () => void;
  selection: ReturnType<typeof useFileSelection>;
  onFileKey: (e: React.KeyboardEvent) => void;
  sidebarRef: React.RefObject<HTMLElement | null>;
  menuOpen: boolean;
  selectionMenu: (e: React.MouseEvent, files: Doc[]) => void;
  switchWorkspace?: () => void;
  renameWorkspace: () => void;
  userLibraries: UserLibraryCommands;
  insert: (name: string) => void;
  example: (name: string, text: string) => void;
  c23: boolean;
  checkLibraries: (language: Language, header?: string) => void;
};
function Search({ w, open }: { w: Workspace; open: Props["open"] }) {
  const [q, set] = useState("");
  const found: { key: string; line: string; where: Location }[] = [];
  if (q.trim())
    for (const doc of w.files) {
      for (const c of doc.cells ?? [{ source: doc.source, id: undefined }]) {
        if (found.length >= 150) break;
        const lines = c.source.split("\n");
        for (let i = 0; i < lines.length && found.length < 150; i++) {
          const col = lines[i].toLowerCase().indexOf(q.toLowerCase());
          if (col !== -1)
            found.push({
              key: doc.id + c.id + i,
              line: lines[i].trim(),
              where: {
                doc,
                cell: c.id,
                line: i + 1,
                col: col + 1,
                len: q.length,
              },
            });
        }
      }
    }
  return (
    <div className="side-body">
      <input
        autoFocus
        id="workspace-search"
        aria-label={t("Search all files")}
        placeholder={t("Search all files")}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {q && (
        <p>
          {found.length === 150
            ? t("More than {count} matching lines", { count: 149 })
            : plural(
                found.length,
                "{count} matching line",
                "{count} matching lines",
              )}
        </p>
      )}
      {found.map(({ where, line, key }) => (
        <button className="match" key={key} onClick={() => open(where)}>
          <b>
            {where.doc.name} · {where.line}
          </b>
          <code>{line}</code>
        </button>
      ))}
    </div>
  );
}
export function Sidebar(p: Props) {
  // Here, so that a folded outline stays folded when the panel changes.
  const [outline, setOutline] = useState(true);
  const el = p.sidebarRef;
  useLayoutEffect(() => sidebarMotion(el.current!), []);
  const { workspace: w, file, side } = p;
  // Some panels are wider than others.
  const shown = useRef(side);
  useLayoutEffect(() => {
    if (shown.current !== side) easeWidth(el.current!);
    shown.current = side;
  }, [side]);
  const { files: selection, all, begin, selecting } = p.selection;
  const showSelection = side === "Explorer" && selecting;
  function selectAll(on: boolean) {
    // The title controls disappear when selection mode changes.
    if (document.activeElement?.closest(".side-title")) el.current?.focus();
    p.selection.selectAll(on);
  }
  return (
    <aside
      ref={el}
      className="sidebar"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (side !== "Explorer" || p.menuOpen) return;
        if (e.altKey || e.shiftKey || e.nativeEvent.isComposing) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
          e.preventDefault();
          selectAll(true);
        } else if (e.key === "Escape" && selecting) {
          e.stopPropagation();
          selectAll(false);
        } else p.onFileKey(e);
      }}
    >
      <div
        className={showSelection ? "side-title file-selection" : "side-title"}
      >
        {showSelection ? (
          <>
            <label
              className="file-check"
              title={all ? t("Deselect all files") : t("Select all files")}
            >
              <input
                type="checkbox"
                aria-label={t("Select all files")}
                ref={(el) => {
                  if (el) el.indeterminate = !all && selection.length > 0;
                }}
                checked={all}
                onChange={(e) => selectAll(e.target.checked)}
              />
            </label>
            <button
              className="selection-menu"
              aria-haspopup="menu"
              disabled={!selection.length}
              title={t("Actions for selected files")}
              onClick={(e) => p.selectionMenu(e, selection)}
            >
              {plural(
                selection.length,
                "{count} selected",
                "{count} selected||files",
              )}
              <ChevronDown />
            </button>
            <span className="fill" />
            <IconButton
              label={t("Clear selection")}
              textLabel={t("Clear")}
              onClick={() => selectAll(false)}
            >
              <X />
            </IconButton>
          </>
        ) : (
          <>
            {side && t(side)}
            <span className="fill" />
          </>
        )}
        {side === "Explorer" && !selecting && (
          <>
            {w.files.length > 0 && (
              <IconButton
                className="begin-selection"
                label={t("Select files")}
                textLabel={t("Select")}
                onClick={begin}
              >
                <ListChecks />
              </IconButton>
            )}
            <IconButton
              label={t("New file")}
              textLabel={t("New")}
              onClick={p.create}
            >
              <FilePlus2 />
            </IconButton>
            <IconButton
              label={t("New folder")}
              textLabel={t("Folder")}
              onClick={p.createFolder}
            >
              <FolderPlus />
            </IconButton>
            <IconButton
              label={t("Open files")}
              textLabel={t("Open")}
              onClick={p.importFiles}
            >
              <FolderOpen />
            </IconButton>
            {p.tree.hasFolders && (
              <IconButton
                label={
                  p.tree.canCollapse
                    ? t("Collapse all folders")
                    : t("Expand all folders")
                }
                textLabel={p.tree.canCollapse ? t("Collapse") : t("Expand")}
                onClick={() => p.tree.setAllFolders(!p.tree.canCollapse)}
              >
                {p.tree.canCollapse ? <ChevronsDownUp /> : <ChevronsUpDown />}
              </IconButton>
            )}
          </>
        )}
        {p.narrow && (
          <IconButton
            label={t("Close sidebar")}
            textLabel={t("Close")}
            onClick={p.close}
          >
            <PanelLeftClose />
          </IconButton>
        )}
      </div>
      {side === "Explorer" && (
        <>
          <FileTree
            workspace={w}
            tree={p.tree}
            selection={p.selection}
            commands={p.explorer}
            open={(doc) => p.open({ doc })}
            fileMenu={p.fileMenu}
            paste={p.paste}
            switchWorkspace={p.switchWorkspace}
            renameWorkspace={p.renameWorkspace}
          />
          <Outline
            file={file}
            open={p.open}
            shown={outline}
            show={setOutline}
          />
        </>
      )}
      {side === "TODO Explorer" && (
        <TodoExplorer files={w.files} open={p.open} />
      )}
      {side === "Search" && <Search w={w} open={p.open} />}
      {side === "Libraries" && (
        <Libraries
          file={file}
          files={w.files}
          c23={p.c23}
          own={p.userLibraries}
          insert={p.insert}
          example={p.example}
          check={p.checkLibraries}
        />
      )}
      {side === "History" && <HistoryPanel file={file} {...p.history} />}
      {p.children}
      <div
        className="side-size"
        title={t("Drag to resize, double-click to fit the names")}
        onDoubleClick={() => fitWidth(el.current!)}
        onPointerDown={(e) => {
          const start = e.clientX,
            node = el.current!,
            width = node.clientWidth;
          // Follow the pointer exactly instead of easing after it.
          node.dataset.resizing = "";
          const resize = (ev: PointerEvent) =>
            setPanelWidth(node, width + forward(ev.clientX - start));
          window.addEventListener("pointermove", resize);
          window.addEventListener(
            "pointerup",
            () => {
              window.removeEventListener("pointermove", resize);
              delete node.dataset.resizing;
            },
            { once: true },
          );
        }}
      />
    </aside>
  );
}
