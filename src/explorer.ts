import { allFolders, type Doc, type Workspace } from "./model.ts";
import { dirname, parents } from "./paths.ts";

export type TreeRow =
  | { type: "folder"; path: string; depth: number; open: boolean }
  | { type: "file"; doc: Doc; depth: number };

function groupByFolder<T>(items: T[], path: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const folder = dirname(path(item));
    groups.set(folder, [...(groups.get(folder) ?? []), item]);
  }
  return groups;
}

// The visible Explorer rows from top to bottom: folders first by name, then
// files in the order they were added.
export function treeRows(w: Workspace, collapsed: Set<string>): TreeRow[] {
  const folders = groupByFolder(allFolders(w), (path) => path);
  const files = groupByFolder(w.files, (f) => f.name);
  const rows: TreeRow[] = [];
  function visit(folder: string, depth: number) {
    for (const path of folders.get(folder) ?? []) {
      const open = !collapsed.has(path);
      rows.push({ type: "folder", path, depth, open });
      if (open) visit(path, depth + 1);
    }
    for (const doc of files.get(folder) ?? [])
      rows.push({ type: "file", doc, depth });
  }
  visit("", 0);
  return rows;
}

// Open every folder above a path.
export function revealed(collapsed: Set<string>, path: string) {
  const hidden = parents(path).filter((folder) => collapsed.has(folder));
  return hidden.length
    ? new Set([...collapsed].filter((folder) => !hidden.includes(folder)))
    : collapsed;
}
