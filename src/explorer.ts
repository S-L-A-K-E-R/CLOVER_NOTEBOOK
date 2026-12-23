import { allFolders, compareNames, type Doc, type Workspace } from "./model.ts";
import { dirname, isInside, parents } from "./paths.ts";

export type TreeRow =
  | { type: "folder"; path: string; depth: number; open: boolean }
  | { type: "file"; doc: Doc; depth: number };

function groupByFolder<T>(items: T[], path: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const folder = dirname(path(item));
    const group = groups.get(folder);
    if (group) group.push(item);
    else groups.set(folder, [item]);
  }
  return groups;
}

export const sortedByName = (files: Doc[]) =>
  files.toSorted((a, b) => compareNames(a.name, b.name));

// The visible Explorer rows from top to bottom: folders first, then files, both
// by name.
export function treeRows(w: Workspace, expanded: Set<string>): TreeRow[] {
  const folders = groupByFolder(allFolders(w), (path) => path);
  const files = groupByFolder(sortedByName(w.files), (f) => f.name);
  const rows: TreeRow[] = [];
  function visit(folder: string, depth: number) {
    for (const path of folders.get(folder) ?? []) {
      const open = expanded.has(path);
      rows.push({ type: "folder", path, depth, open });
      if (open) visit(path, depth + 1);
    }
    for (const doc of files.get(folder) ?? [])
      rows.push({ type: "file", doc, depth });
  }
  visit("", 0);
  return rows;
}

// The rows after a change that only edited files, or undefined if a name or a
// folder changed. Every key press is such a change, and sorting all files again
// for it would be slow in a large project.
export function editedRows(
  rows: TreeRow[],
  before: Workspace,
  after: Workspace,
): TreeRow[] | undefined {
  if (
    before.folders !== after.folders ||
    before.files.length !== after.files.length
  )
    return;
  const edited = new Map<Doc, Doc>();
  for (const [i, old] of before.files.entries()) {
    const file = after.files[i];
    if (file === old) continue;
    if (file.id !== old.id || file.name !== old.name) return;
    edited.set(old, file);
  }
  return edited.size
    ? rows.map((row) => {
        const doc = row.type === "file" && edited.get(row.doc);
        return doc ? { ...row, doc } : row;
      })
    : rows;
}

// Whether the visible rows have an open and a closed folder. A closed folder
// inside another closed one does not count, because nobody sees it.
export function folderStates(rows: TreeRow[]) {
  const has = (open: boolean) =>
    rows.some((row) => row.type === "folder" && row.open === open);
  return { anyOpen: has(true), anyClosed: has(false) };
}

// The open folders, with every folder above a path opened too.
export function revealed(expanded: Set<string>, path: string) {
  const closed = parents(path).filter((folder) => !expanded.has(folder));
  return closed.length ? new Set([...expanded, ...closed]) : expanded;
}

// A folder that gets another path stays open, and so do the ones inside it.
export function movedFolder(expanded: Set<string>, from: string, to: string) {
  return new Set(
    [...expanded].map((path) =>
      path === from || isInside(path, from)
        ? to + path.slice(from.length)
        : path,
    ),
  );
}
