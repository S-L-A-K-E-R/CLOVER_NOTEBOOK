import { TodoExplorer } from "./TodoExplorer";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  FilePlus2,
  FolderPlus,
  ListChecks,
  FolderOpen,
  FileCode2,
  Text,
  Braces,
  PanelLeftClose,
  X,
} from "lucide-react";
import {
  outlineFunctions,
  outlineHeadings,
  type OutlineHeading,
} from "../editor/outline";
import type { Doc, Workspace } from "../model";
import { isCSource, isMarkdown } from "../workspace";
import { Libraries } from "./Libraries";
import { IconButton } from "./common";
import { FileTree, type ExplorerCommands } from "./FileTree";
import { Fold } from "./Fold";
import { HistoryPanel, type HistoryCommands } from "./History";
import { easeWidth, sidebarMotion } from "./motion";
import type { useFileSelection, useFileTree } from "./useFileTree";
import { interfaceScale, rem } from "./scale";
export type Side =
  | "Explorer"
  | "Search"
  | "GitHub"
  | "Commit"
  | "Libraries"
  | "History"
  | "Extensions"
  | "TODO Explorer"
  | "Variables";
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
  insert: (name: string) => void;
  example: (name: string, text: string) => void;
  checkLibraries: (header?: string) => void;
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
        aria-label="Search all files"
        placeholder="Search all files"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {q && (
        <p>
          {found.length}
          {found.length === 150 ? "+" : ""} matching lines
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
  const source = (side === "Explorer" && file?.source) || "";
  const markdown = !!file && isMarkdown(file);
  const headings = useMemo(
    () => (markdown ? outlineHeadings(source) : []),
    [source, markdown],
  );
  const code = !!file && isCSource(file);
  const functions = useMemo(
    () => (code ? outlineFunctions(source) : []),
    [source, code],
  );
  const topLevel = Math.min(...headings.map(({ level }) => level));
  let codeNumber = 0;
  const outlineItems: {
    label: string;
    Icon: typeof Text;
    line: number;
    cell?: string;
    heading?: OutlineHeading;
  }[] =
    file?.cells?.map((c) => ({
      label:
        c.kind === "markdown"
          ? c.source.split("\n")[0].replace(/^#+\s*/, "") || "Markdown"
          : (c.kind === "code" ? "Code" : "Declarations") + " " + ++codeNumber,
      Icon:
        c.kind === "markdown" ? Text : c.kind === "code" ? FileCode2 : Braces,
      cell: c.id,
      line: 1,
    })) ??
    (markdown
      ? headings.map((heading) => ({
          label: heading.text,
          Icon: Text,
          line: heading.line,
          heading,
        }))
      : functions.map(({ name, line }) => ({
          label: name + "()",
          Icon: Braces,
          line,
        })));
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
              title={all ? "Deselect all files" : "Select all files"}
            >
              <input
                type="checkbox"
                aria-label="Select all files"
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
              title="Actions for selected files"
              onClick={(e) => p.selectionMenu(e, selection)}
            >
              {selection.length} selected <ChevronDown />
            </button>
            <span className="fill" />
            <IconButton
              label="Clear selection"
              textLabel="Clear"
              onClick={() => selectAll(false)}
            >
              <X />
            </IconButton>
          </>
        ) : (
          <>
            {side}
            <span className="fill" />
          </>
        )}
        {side === "Explorer" && !selecting && (
          <>
            {w.files.length > 0 && (
              <IconButton
                className="begin-selection"
                label="Select files"
                textLabel="Select"
                onClick={begin}
              >
                <ListChecks />
              </IconButton>
            )}
            <IconButton label="New file" textLabel="New" onClick={p.create}>
              <FilePlus2 />
            </IconButton>
            <IconButton
              label="New folder"
              textLabel="Folder"
              onClick={p.createFolder}
            >
              <FolderPlus />
            </IconButton>
            <IconButton
              label="Open files"
              textLabel="Open"
              onClick={p.importFiles}
            >
              <FolderOpen />
            </IconButton>
          </>
        )}
        {p.narrow && (
          <IconButton label="Close sidebar" textLabel="Close" onClick={p.close}>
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
          <button
            className="outline-title"
            onClick={() => setOutline(!outline)}
          >
            {outline ? <ChevronDown /> : <ChevronRight />}Outline
          </button>
          <Fold open={outline} className="outline">
            {file && outlineItems.length ? (
              outlineItems.map(({ label, Icon, line, cell, heading }, i) => (
                <button
                  key={i}
                  style={
                    heading && {
                      paddingLeft: rem(10 + (heading.level - topLevel) * 12),
                    }
                  }
                  onClick={() => p.open({ doc: file, line, cell, heading })}
                >
                  <Icon />
                  {label}
                </button>
              ))
            ) : (
              <small>{markdown ? "No headings" : "No symbols"}</small>
            )}
          </Fold>
        </>
      )}
      {side === "TODO Explorer" && (
        <TodoExplorer files={w.files} open={p.open} />
      )}
      {side === "Search" && <Search w={w} open={p.open} />}
      {side === "Libraries" && (
        <Libraries
          file={file}
          insert={p.insert}
          example={p.example}
          check={p.checkLibraries}
        />
      )}
      {side === "History" && <HistoryPanel file={file} {...p.history} />}
      {p.children}
      <div
        className="side-size"
        onPointerDown={(e) => {
          const start = e.clientX,
            node = el.current!,
            width = node.clientWidth,
            scale = interfaceScale();
          // Follow the pointer exactly instead of easing after it.
          node.dataset.resizing = "";
          const resize = (ev: PointerEvent) =>
            el.current?.style.setProperty(
              "--sw",
              rem(
                Math.max(
                  188,
                  Math.min(innerWidth * 0.45, width + ev.clientX - start) /
                    scale,
                ),
              ),
            );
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
