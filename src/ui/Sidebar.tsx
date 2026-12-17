import { useState, useRef } from "react";
import {
  ChevronRight,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  MoreHorizontal,
  Plus,
  Clock3,
  Folder,
  Box,
  FileCode2,
  Text,
  Braces,
  RotateCcw,
  PanelLeftClose,
} from "lucide-react";
import type { Doc, Workspace } from "../model";
import type { Snapshot } from "../storage";
import { libraries } from "../libraries";
import { FileIcon, IconButton } from "./common";
export type Side = "Explorer" | "Search" | "Libraries" | "History";
export type Location = {
  doc: Doc;
  cell?: string;
  line?: number;
  col?: number;
  len?: number;
};
type Props = {
  side: Side;
  workspace: Workspace;
  file?: Doc;
  versions: Snapshot[];
  narrow: boolean;
  close: () => void;
  open: (l: Location) => void;
  create: () => void;
  importFiles: () => void;
  fileMenu: (e: React.MouseEvent, f: Doc) => void;
  renameWorkspace: () => void;
  insert: (name: string) => void;
  example: (name: string, text: string) => void;
  saveVersion: () => void;
  restore: (snapshot: Snapshot) => void;
  clear: () => void;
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
  const [tree, setTree] = useState(true),
    [outline, setOutline] = useState(true),
    [library, setLibrary] = useState(-1);
  const el = useRef<HTMLElement>(null);
  const { workspace: w, file, side } = p;
  let codeNumber = 0;
  const outlineItems =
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
    file?.source.split("\n").flatMap((line, i) => {
      const fn = line.match(/^\s*(?:[\w*]+\s+)+\**(\w+)\s*\([^;]*\)\s*\{?\s*$/);
      return fn
        ? [{ label: fn[1] + "()", Icon: Braces, line: i + 1, cell: undefined }]
        : [];
    }) ??
    [];
  return (
    <aside ref={el} className="sidebar">
      <div className="side-title">
        {side}
        <span className="fill" />
        {side === "Explorer" && (
          <>
            <IconButton label="New file" onClick={p.create}>
              <FilePlus2 />
            </IconButton>
            <IconButton label="Open files" onClick={p.importFiles}>
              <FolderOpen />
            </IconButton>
          </>
        )}
        {p.narrow && (
          <IconButton label="Close sidebar" onClick={p.close}>
            <PanelLeftClose />
          </IconButton>
        )}
      </div>
      {side === "Explorer" && (
        <>
          <div className="tree-root">
            <button onClick={() => setTree(!tree)} aria-expanded={tree}>
              {tree ? <ChevronDown /> : <ChevronRight />}
              <Folder />
              {w.name}
            </button>
            <IconButton label="Rename workspace" onClick={p.renameWorkspace}>
              <MoreHorizontal />
            </IconButton>
          </div>
          <div className="files-scroll">
            {tree &&
              w.files.map((f) => (
                <div
                  key={f.id}
                  className={"file-row " + (w.active === f.id ? "current" : "")}
                  onContextMenu={(e) => p.fileMenu(e, f)}
                >
                  <button onClick={() => p.open({ doc: f })}>
                    <FileIcon name={f.name} />
                    <span>{f.name}</span>
                  </button>
                  <IconButton
                    label={"Options for " + f.name}
                    onClick={(e) => p.fileMenu(e, f)}
                  >
                    <MoreHorizontal />
                  </IconButton>
                </div>
              ))}
          </div>
          <button
            className="outline-title"
            onClick={() => setOutline(!outline)}
          >
            {outline ? <ChevronDown /> : <ChevronRight />}Outline
          </button>
          {outline && (
            <div className="outline">
              {file && outlineItems.length ? (
                outlineItems.map(({ label, Icon, line, cell }, i) => (
                  <button
                    key={i}
                    onClick={() => p.open({ doc: file, line, cell })}
                  >
                    <Icon />
                    {label}
                  </button>
                ))
              ) : (
                <small>No symbols</small>
              )}
            </div>
          )}
        </>
      )}
      {side === "Search" && <Search w={w} open={p.open} />}
      {side === "Libraries" && (
        <div className="side-body">
          <p>Insert a header or open a standalone C example.</p>
          {libraries.map((lib, i) => (
            <div className="library" key={lib.name}>
              <button onClick={() => setLibrary(library === i ? -1 : i)}>
                <Box />
                {lib.name}
                <span className="fill" />
                {library === i ? <ChevronDown /> : <ChevronRight />}
              </button>
              {library === i && (
                <div>
                  <code>{lib.header}</code>
                  <p>{lib.description}</p>
                  <button
                    className="border"
                    onClick={() => p.insert(lib.header)}
                  >
                    <Plus />
                    Add include
                  </button>
                  <button
                    className="link"
                    onClick={() => p.example(lib.file, lib.example)}
                  >
                    Open example
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {side === "History" && (
        <div className="side-body">
          <button className="border" disabled={!file} onClick={p.saveVersion}>
            <Plus />
            Save snapshot
          </button>
          <p>
            The last 20 snapshots and deleted files are stored here. Restore
            opens a new copy.
          </p>
          {p.versions.map((v) => (
            <button className="match" key={v.id} onClick={() => p.restore(v)}>
              <b>
                <Clock3 />
                {v.file.name}
                <RotateCcw />
              </b>
              <small>{new Date(v.when).toLocaleString()}</small>
            </button>
          ))}
          {p.versions.length > 0 && (
            <button className="link" onClick={p.clear}>
              Clear history
            </button>
          )}
        </div>
      )}
      <div
        className="side-size"
        onPointerDown={(e) => {
          const start = e.clientX,
            width = el.current!.clientWidth;
          const resize = (ev: PointerEvent) =>
            el.current?.style.setProperty(
              "--sw",
              Math.max(
                188,
                Math.min(innerWidth * 0.45, width + ev.clientX - start),
              ) + "px",
            );
          window.addEventListener("pointermove", resize);
          window.addEventListener(
            "pointerup",
            () => window.removeEventListener("pointermove", resize),
            { once: true },
          );
        }}
      />
    </aside>
  );
}
