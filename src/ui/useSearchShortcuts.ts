import { useEffect, useRef } from "react";
import {
  closeSearchPanel,
  openSearchPanel,
  searchPanelOpen,
} from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import type { EditorState } from "@codemirror/state";
import type { Side } from "./Sidebar";

type Origin = {
  view: EditorView;
  doc: EditorState["doc"];
  selection: EditorState["selection"];
};
function remember(view: EditorView): Origin {
  return { view, doc: view.state.doc, selection: view.state.selection };
}
function restore(origin: Origin | undefined) {
  if (!origin?.view.dom.isConnected) return;
  const { view, doc, selection } = origin;
  // A replacement or another edit can invalidate the saved offsets.
  if (view.state.doc === doc && !view.state.selection.eq(selection))
    view.dispatch({ selection, scrollIntoView: true });
  view.focus();
}

export function useSearchShortcuts(
  side: Side | null,
  sidebar: (side: Side | null) => void,
  current: () => EditorView | undefined,
  blocked: boolean,
) {
  const prior = useRef<Side | null>(null);
  const workspace = useRef<Origin | undefined>(undefined);
  const local = useRef<Origin | undefined>(undefined);
  const field = () =>
    document.getElementById("workspace-search") as HTMLInputElement | null;
  // Notebook cells are independent editors and may stay mounted after
  // focus moves. Close the previous cell's panel before opening another.
  function closeOtherEditor(view?: EditorView) {
    const previous = local.current?.view;
    if (previous && previous !== view) {
      if (previous.dom.isConnected) closeSearchPanel(previous);
      local.current = undefined;
    }
  }
  function searchEditor(view: EditorView) {
    closeOtherEditor(view);
    if (side === "Search") sidebar(prior.current);
    if (!searchPanelOpen(view.state) || local.current?.view !== view)
      local.current = remember(view);
    return openSearchPanel(view);
  }
  function searchWorkspace() {
    if (side !== "Search") prior.current = side;
    const view = current();
    closeOtherEditor(view);
    if (view && !field()?.contains(document.activeElement)) {
      workspace.current =
        local.current?.view === view && searchPanelOpen(view.state)
          ? local.current
          : remember(view);
    }
    if (view) closeSearchPanel(view);
    local.current = undefined;
    sidebar("Search");
    // autoFocus handles mount. Repeat shortcuts must focus the existing input.
    field()?.focus();
    field()?.select();
  }
  useEffect(() => {
    if (side !== "Search") workspace.current = undefined;
    function handle(e: KeyboardEvent) {
      if (
        blocked ||
        e.isComposing ||
        e.defaultPrevented ||
        e.altKey ||
        !(e.target instanceof HTMLElement)
      )
        return;
      const view = current();
      const inEditor = view?.dom.contains(e.target);
      const inSearch = side === "Search" && !!e.target.closest(".sidebar");
      const find = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f";
      if (find && e.shiftKey) {
        searchWorkspace();
      } else if (find && view && (inEditor || inSearch)) {
        searchEditor(view);
      } else if (e.key === "Escape" && inSearch) {
        sidebar(prior.current);
        restore(workspace.current ?? (view && remember(view)));
      } else if (
        e.key === "Escape" &&
        view &&
        inEditor &&
        searchPanelOpen(view.state) &&
        e.target.closest(".cm-search")
      ) {
        closeSearchPanel(view);
        if (local.current?.view === view) restore(local.current);
        local.current = undefined;
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }
    // CodeMirror also resolves shifted letters against its Mod-f binding.
    // Route the shortcut before the editor or browser handles it.
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  });
  return { searchWorkspace, searchEditor };
}
