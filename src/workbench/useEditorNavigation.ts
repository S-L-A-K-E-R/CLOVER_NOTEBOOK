import {
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { EditorView } from "@codemirror/view";
import type { Doc, Workspace } from "../model";
import { jump } from "../ui/Editor";
import { motionAllowed } from "../ui/motion";
import type { Location } from "../ui/Sidebar";
import { openTabs } from "../workspace";

function scrollToCell(id: string, behavior: ScrollBehavior = "instant") {
  document
    .querySelector(`[data-cell="${id}"]`)
    ?.scrollIntoView({ block: "nearest", behavior });
}

// Tracks the mounted editors, the selected cell and the caret, and moves
// between them. An editor id is a cell id in a notebook, else the file id.
export function useEditorNavigation({
  workspace,
  setWorkspace,
  file,
  onOpen,
}: {
  workspace: Workspace;
  setWorkspace: Dispatch<SetStateAction<Workspace>>;
  file?: Doc;
  onOpen: (location: Location) => void;
}) {
  const [selected, select] = useState("");
  const [position, setPosition] = useState([1, 1]);
  const editors = useRef(new Map<string, EditorView>());
  // The notebook assigns this to expand a collapsed chapter around a cell.
  const revealCell = useRef<(id: string) => void>(() => {});

  const currentId = () =>
    file?.cells?.find((c) => c.id === selected)?.id ??
    file?.cells?.find((c) => c.kind !== "markdown")?.id ??
    file?.id ??
    "";
  const currentEditor = () => editors.current.get(currentId());

  function focusCell(id: string) {
    requestAnimationFrame(() => {
      revealCell.current(id);
      select(id);
      editors.current.get(id)?.focus();
      scrollToCell(id, motionAllowed() ? "smooth" : "instant");
    });
  }

  // Focus the newly mounted editor in the same commit as the tab change.
  // A deferred animation frame could lose the first shortcut to the tab button.
  const pending = useRef<Location | null>(null);
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target || target.doc.id !== workspace.active) return;
    pending.current = null;
    const { doc, cell: cellId, line, col, len } = target;
    const view = editors.current.get(cellId ?? doc.id);
    if (cellId) {
      revealCell.current(cellId);
      select(cellId);
      scrollToCell(cellId);
    }
    if (view && line) jump(view, line, col, len);
    else if (view && !doc.cells) view.focus();
  }, [workspace]);

  function open(location: Location, docs = [location.doc]) {
    const { doc } = location;
    pending.current = location;
    if (doc.id !== workspace.active) {
      setPosition([1, 1]);
      select("");
    }
    setWorkspace((old) => openTabs(old, doc, docs));
    onOpen(location);
  }
  return {
    editors,
    selected,
    select,
    position,
    setPosition,
    revealCell,
    currentId,
    currentEditor,
    focusCell,
    open,
  };
}
export type EditorNavigation = ReturnType<typeof useEditorNavigation>;
