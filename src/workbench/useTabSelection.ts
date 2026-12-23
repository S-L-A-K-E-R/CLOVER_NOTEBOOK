import { useEffect, useState } from "react";
import type { Doc } from "../model";
import { toggleItem, type Selection } from "../selection";

// Several tabs picked with Ctrl+click or Shift+click. The open file counts as
// the first one picked, and opening another file ends the selection.
export function useTabSelection(open: Doc[], active: string) {
  const [state, setState] = useState<Selection & { active: string }>();
  const current = state?.active === active ? state : undefined;
  const files = open.filter((f) => current?.ids.has(f.id));
  // The open file on its own looks and behaves like no selection.
  const selecting = files.some((f) => f.id !== active);

  useEffect(() => {
    if (!selecting) return;
    const click = (e: MouseEvent) => {
      if (!(e.target as Element).closest(".tab")) setState(undefined);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setState(undefined);
    };
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [selecting]);

  const has = (f: Doc) => selecting && files.includes(f);
  return {
    selecting,
    has,
    // What an action on this tab applies to.
    group: (f: Doc) => (has(f) ? files : [f]),
    clear: () => setState(undefined),
    toggle: (f: Doc, range: boolean) => {
      const ids = new Set([active]);
      const from = selecting
        ? current!
        : { ids, anchor: { id: active, base: ids } };
      setState({
        active,
        ...toggleItem(
          from,
          open.map((doc) => doc.id),
          f.id,
          range,
        ),
      });
    },
  };
}
