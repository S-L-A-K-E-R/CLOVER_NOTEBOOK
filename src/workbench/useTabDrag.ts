import { useRef, useState, type DragEvent } from "react";
import type { Doc } from "../model";
import { isReversed } from "../ui/direction";

// The first tab whose middle is after the pointer, or null after the last tab.
function tabAfter(e: DragEvent) {
  const tabs =
    e.currentTarget.querySelectorAll<HTMLElement>(".tab:not(.leaving)");
  const reversed = isReversed(e.currentTarget);
  for (const tab of tabs) {
    const { left, width } = tab.getBoundingClientRect();
    if (e.clientX < left + width / 2 !== reversed) return tab.dataset.item!;
  }
  return null;
}

// Drags tabs to a new place in the tab bar. `changes` tells whether dropping
// them there would move anything.
export function useTabDrag(
  changes: (files: Doc[], before: string | null) => boolean,
  move: (files: Doc[], before: string | null) => void,
) {
  const dragged = useRef<Doc[] | null>(null);
  // Where the tabs would land, while the pointer is over the tab bar.
  const [drop, setDrop] = useState<{ files: Doc[]; before: string | null }>();
  function end() {
    dragged.current = null;
    setDrop(undefined);
  }
  return {
    drop,
    start: (e: DragEvent, files: Doc[]) => {
      dragged.current = files;
      e.dataTransfer.effectAllowed = "move";
      // Firefox starts a drag only when it carries data.
      e.dataTransfer.setData("text/plain", "");
    },
    // Files dragged from the computer keep going to the window's own handler.
    bar: {
      onDragOver: (e: DragEvent) => {
        const files = dragged.current;
        if (!files) return;
        e.preventDefault();
        e.stopPropagation();
        // Ctrl may still be held after Ctrl+click, which would mean a copy.
        e.dataTransfer.dropEffect = "move";
        const before = tabAfter(e);
        if (!changes(files, before)) setDrop(undefined);
        else if (drop?.before !== before || drop.files !== files)
          setDrop({ files, before });
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDrop(undefined);
      },
      onDrop: (e: DragEvent) => {
        if (!dragged.current) return;
        e.preventDefault();
        e.stopPropagation();
        move(dragged.current, tabAfter(e));
        end();
      },
      onDragEnd: end,
    },
  };
}
