import {
  cell,
  validName,
  type Cell,
  type Doc,
  type Workspace,
} from "./model.ts";
import { editedCells } from "./notebook.ts";

// Pure workspace updates. Keep React and the DOM out of this module so that
// every rule here stays testable with plain `node --test`.

const maxWorkspaceName = 48;
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function insertFile(w: Workspace, f: Doc): Workspace {
  return {
    ...w,
    files: [...w.files, f],
    tabs: [...w.tabs, f.id],
    active: f.id,
  };
}

export function patchDoc(
  w: Workspace,
  id: string,
  patch: (current: Doc) => Doc,
): Workspace {
  return {
    ...w,
    files: w.files.map((doc) => (doc.id === id ? patch(doc) : doc)),
  };
}

export function openTabs(w: Workspace, active: Doc, docs = [active]) {
  return {
    ...w,
    active: active.id,
    tabs: [...new Set([...w.tabs, ...docs.map((f) => f.id)])],
  };
}

// Closing the active tab moves to its nearest open neighbor on the left.
export function closeTabs(w: Workspace, docs: Doc[]): Workspace {
  const ids = new Set(docs.map((f) => f.id));
  const tabs = w.tabs.filter((id) => !ids.has(id));
  const active = ids.has(w.active)
    ? (w.tabs
        .slice(0, w.tabs.indexOf(w.active))
        .findLast((id) => !ids.has(id)) ??
      tabs[0] ??
      "")
    : w.active;
  return { ...w, tabs, active };
}

export function deleteFiles(w: Workspace, docs: Doc[]): Workspace {
  const ids = new Set(docs.map((f) => f.id));
  return {
    ...closeTabs(w, docs),
    files: w.files.filter((f) => !ids.has(f.id)),
  };
}

export function workspaceNameProblem(name: string, others: Workspace[]) {
  if (!name || name.length > maxWorkspaceName)
    return `Choose a name up to ${maxWorkspaceName} characters.`;
  if (others.some((w) => sameName(w.name, name)))
    return "This workspace name is already in use.";
}

// `target` is the file being renamed, or undefined for a new file.
export function fileNameProblem(name: string, files: Doc[], target?: Doc) {
  if (!validName(name))
    return "Use letters, numbers, spaces, _ or - and a supported extension.";
  if (files.some((f) => f.id !== target?.id && sameName(f.name, name)))
    return "This filename is already in use.";
  if (target && !!target.cells !== name.endsWith(".ccnb"))
    return "Notebook files must keep their .ccnb extension.";
}

export const isCSource = (file: Doc) =>
  !!file.cells || /\.[ch]$/.test(file.name);

// `id` names the editor: a notebook cell, or the file itself.
export const isCEditor = (file: Doc, id: string) =>
  isCSource(file) && file.cells?.find((c) => c.id === id)?.kind !== "markdown";

export const isRunnable = (file?: Doc) =>
  !!(file?.cells || file?.name.endsWith(".c"));

// Whether a recording of `recorded` still describes the current source.
export function sameSource(recorded: Doc, file: Doc) {
  return (
    recorded.id === file.id &&
    recorded.source === file.source &&
    recorded.cells?.length === file.cells?.length &&
    !recorded.cells?.some(
      (c, i) =>
        c.id !== file.cells?.[i].id ||
        c.source !== file.cells[i].source ||
        c.kind !== file.cells[i].kind,
    )
  );
}

export const withCells = (file: Doc, next: Cell[]): Doc => ({
  ...file,
  cells: editedCells(file, next),
});

// Free mode can include a header in the selected C cell. Top to bottom mode
// always uses the first C cell so that later cells see the declarations.
export function prependLine(file: Doc, line: string, selected: string): Doc {
  if (!file.cells) return { ...file, source: line + "\n" + file.source };
  const current = file.cells.findIndex(
    (c) => c.id === selected && c.kind !== "markdown",
  );
  const i =
    current >= 0 && file.executionMode !== "top-to-bottom"
      ? current
      : file.cells.findIndex((c) => c.kind !== "markdown");
  if (i < 0) return withCells(file, [...file.cells, cell("code", line + "\n")]);
  const target = file.cells[i];
  return withCells(
    file,
    file.cells.with(i, { ...target, source: line + "\n" + target.source }),
  );
}
