import { useLayoutEffect } from "react";
import { zoomShortcut } from "../zoom";
import type { Commands } from "./types";

const inEditor = (e: KeyboardEvent) =>
  !!(e.target as HTMLElement)?.closest(".cm-editor");

// Workbench-wide shortcuts. Editors handle their own keys first, and
// useSearchShortcuts owns Ctrl+F. Keep shortcuts.ts in step for the help dialog.
export function useShortcuts({
  dialogOpen,
  terminalView,
  commands,
  onEscape,
  onSave,
  onDownload,
  closeMenu,
}: {
  dialogOpen: boolean;
  // The terminal's own window, if it has one.
  terminalView?: Window;
  commands: Commands;
  onEscape: (e: KeyboardEvent) => void;
  onSave: () => void;
  onDownload: (target: Node) => void;
  closeMenu: () => void;
}) {
  // A layout effect, so shortcuts already work when the editor first appears.
  useLayoutEffect(() => {
    const handle = (e: KeyboardEvent) => {
      const inMainWindow = e.currentTarget === window;
      if (e.key === "Escape") return inMainWindow ? onEscape(e) : closeMenu();
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (mod && k === "s" && !e.altKey && !e.isComposing) {
        e.preventDefault();
        if (e.repeat) return;
        if (!e.shiftKey) return onSave();
        if (dialogOpen) return;
        onDownload(e.target as Node);
        closeMenu();
        return;
      }
      const zoom = zoomShortcut(e);
      if (zoom) {
        e.preventDefault();
        return commands.zoom(zoom);
      }
      if (dialogOpen) return;
      if (e.key === "F8" && !mod && !e.altKey) {
        if (e.shiftKey) commands.stop();
        else if (commands.step) commands.step("on");
        else commands.run();
      } else if (e.key === "F8" && mod && !e.altKey && !e.shiftKey)
        commands.debug();
      else if (commands.step && !mod && !e.altKey && e.key === "F7")
        commands.step(e.shiftKey ? "out" : "into");
      else if (
        commands.step &&
        !mod &&
        !e.altKey &&
        !e.shiftKey &&
        e.key === "F10"
      )
        commands.step("over");
      else if (e.key === "F9" && !mod && !e.altKey && inEditor(e)) {
        commands.toggleBreakpoint();
      } else if (mod && k === "enter" && !inEditor(e)) commands.runCurrent();
      // The rest acts on the main window, which may be out of sight.
      else if (!inMainWindow) return;
      else if (e.key === "F2" && inEditor(e)) commands.renameSymbol();
      else if (mod && k === "k") commands.showDialog({ type: "palette" });
      else if (mod && k === "o") commands.pickFiles();
      else if (mod && k === "p" && !e.shiftKey && !e.altKey) commands.print();
      else if (mod && k === "b") commands.toggleSidebar();
      else if (mod && e.altKey && k === "n") commands.create();
      else if (mod && k === ",") commands.showSettings();
      else if (mod && (e.code === "Backquote" || k === "`"))
        commands.togglePanel();
      else if (e.altKey && e.shiftKey && k === "f") commands.format();
      else return;
      closeMenu();
      e.preventDefault();
    };
    window.addEventListener("keydown", handle);
    terminalView?.addEventListener("keydown", handle);
    return () => {
      window.removeEventListener("keydown", handle);
      terminalView?.removeEventListener("keydown", handle);
    };
  });
}
