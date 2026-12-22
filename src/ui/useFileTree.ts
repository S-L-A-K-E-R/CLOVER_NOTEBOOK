import { useEffect, useMemo, useRef, useState } from "react";
import { revealed, treeRows, type TreeRow } from "../explorer";
import type { Doc, Workspace } from "../model";

// Which folders are open. Lives above the sidebar, which unmounts when hidden.
export function useFileTree(w: Workspace) {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [open, setOpen] = useState(true);
  const rows = useMemo(() => treeRows(w, collapsed), [w, collapsed]);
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
  const anchor = useRef<{ id: string; base: Set<string> } | null>(null);
  const selection = w.files.filter((f) => checked.has(f.id));
  const [showEmpty, setShowEmpty] = useState(false);
  function replace(files: Doc[]) {
    anchor.current = null;
    setShowEmpty(false);
    setChecked(new Set(files.map((f) => f.id)));
  }
  const all = selection.length === w.files.length;
  function selectAll(on: boolean) {
    replace(on ? w.files : []);
  }
  function toggle(id: string, shift: boolean) {
    setShowEmpty(false);
    // Rebuild a Shift range from its original selection so it can also shrink.
    const start = anchor.current;
    if (shift && start) {
      // Follow the order on screen, and leave out files in collapsed folders.
      const visible = rows.flatMap((row) =>
        row.type === "file" ? [row.doc] : [],
      );
      const a = visible.findIndex((f) => f.id === start.id);
      if (a !== -1) {
        const b = visible.findIndex((f) => f.id === id);
        const next = new Set(start.base);
        for (const f of visible.slice(Math.min(a, b), Math.max(a, b) + 1))
          next.add(f.id);
        setChecked(next);
        return;
      }
    }
    const next = new Set(selection.map((f) => f.id));
    if (next.has(id)) next.delete(id);
    else next.add(id);
    anchor.current = next.has(id) ? { id, base: next } : null;
    setChecked(next);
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
