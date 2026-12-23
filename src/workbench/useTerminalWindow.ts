import { useRef, useState } from "react";
import { openChildWindow, type View } from "../ui/childWindow";

// The terminal's own browser window. `view` is set while the terminal is there.
export function useTerminalWindow() {
  const [view, setView] = useState<View>();
  const opening = useRef(false);
  // Returns false when the browser blocks the window.
  function open() {
    if (view) view.focus();
    if (view || opening.current) return true;
    const shown = document.querySelector(".terminal")?.getBoundingClientRect();
    opening.current = openChildWindow({
      title: "Terminal · CLOVER NOTEBOOK",
      width: Math.min(Math.max(shown?.width ?? 0, 640), 1000),
      height: Math.min(Math.max(shown?.height ?? 0, 420), 800),
      onReady: setView,
      onClose: () => {
        opening.current = false;
        setView(undefined);
      },
    });
    return opening.current;
  }
  return { view, open, close: () => view?.close() };
}
export type TerminalWindow = ReturnType<typeof useTerminalWindow>;
// Phones would open a tab instead, and pause the page that runs the program.
export const terminalWindowAvailable = () =>
  !matchMedia("(hover: none)").matches;
