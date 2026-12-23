import { useEffect, useMemo, useRef, useState } from "react";
import {
  editedRows,
  folderStates,
  revealed,
  sortedByName,
  treeRows,
  type TreeRow,
} from "../explorer";
import { allFolders, type Doc, type Workspace } from "../model";
import { toggleItem, type Selection } from "../selection";

// Which folders are open. Lives above the sidebar, which unmounts when hidden.
export function useFileTree(w: Workspace) {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [open, setOpen] = useState(true);
  const last = useRef<{
    w: Workspace;
    collapsed: Set<string>;
    rows: TreeRow[];
  }>(undefined);
  const rows = useMemo(() => {
    const old = last.current;
    return (
      (old?.collapsed === collapsed && editedRows(old.rows, old.w, w)) ||
      treeRows(w, collapsed)
    );
  }, [w, collapsed]);
  last.current = { w, collapsed, rows };
  const folders = useMemo(() => folderStates(rows), [rows]);
  const reveal = (path: string) => setCollapsed((old) => revealed(old, path));
  const active = w.files.find((f) => f.id === w.active)?.name;
  useEffect(() => {
    if (active) reveal(active);
  }, [active]);
  return {
    rows,
    open,
    setOpen,
    reveal,
    hasFolders: folders.anyOpen || folders.anyClosed,
    // With the whole list folded away, no folder is on show.
    canCollapse: open && folders.anyOpen,
    canExpand: !open || folders.anyClosed,
    setAllFolders(expand: boolean) {
      setOpen(true);
      setCollapsed(new Set(expand ? [] : allFolders(w)));
    },
    setFolder: (path: string, expand: boolean) =>
      setCollapsed((old) => {
        const next = new Set(old);
        if (expand) next.delete(path);
        else next.add(path);
        return next;
      }),
  };
}

export function useFileSelection(w: Workspace, rows: TreeRow[]) {
  const [checked, setChecked] = useState(new Set<string>());
  const anchor = useRef<Selection["anchor"]>(undefined);
  const selection = sortedByName(w.files.filter((f) => checked.has(f.id)));
  const [showEmpty, setShowEmpty] = useState(false);
  function replace(files: Doc[]) {
    anchor.current = undefined;
    setShowEmpty(false);
    setChecked(new Set(files.map((f) => f.id)));
  }
  const all = selection.length === w.files.length;
  function selectAll(on: boolean) {
    replace(on ? w.files : []);
  }
  function toggle(id: string, shift: boolean) {
    setShowEmpty(false);
    // Follow the order on screen, and leave out files in collapsed folders.
    const visible = rows.flatMap((row) =>
      row.type === "file" ? [row.doc.id] : [],
    );
    const ids = new Set(selection.map((f) => f.id));
    const next = toggleItem(
      { ids, anchor: anchor.current },
      visible,
      id,
      shift,
    );
    anchor.current = next.anchor;
    setChecked(next.ids);
  }
  return {
    checked,
    files: selection,
    all,
    selectAll,
    toggle,
    replace,
    selecting: showEmpty || selection.length > 0,
    begin: () => setShowEmpty(true),
  };
}
