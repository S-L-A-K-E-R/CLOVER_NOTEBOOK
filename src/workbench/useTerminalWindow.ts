import { useRef, useState } from "react";
import { openChildWindow, openWindowOnTop, type View } from "../ui/childWindow";
import { t } from "../i18n/translate.ts";

// The terminal's own browser window. `view` is set while the terminal is there,
// and `onTop` while that window stays above all others.
export function useTerminalWindow() {
  const [shown, show] = useState<{ view: View; onTop: boolean }>();
  // The same window, for events that arrive before React draws again.
  const current = useRef<View>(undefined);
  const opening = useRef(false);

  // Opens the window, or replaces it to change whether it stays on top. Starts
  // at once, because browsers only allow it during the click.
  async function open(onTop = false) {
    const old = current.current;
    if (opening.current) return "opened";
    if (old && shown?.onTop === onTop) {
      old.focus();
      return "opened";
    }
    const panel = document.querySelector(".terminal")?.getBoundingClientRect();
    let ready = false;
    const options = {
      title: t("Terminal · CLOVER NOTEBOOK"),
      width:
        old?.innerWidth ?? Math.min(Math.max(panel?.width ?? 0, 640), 1000),
      height:
        old?.innerHeight ?? Math.min(Math.max(panel?.height ?? 0, 420), 800),
      onReady: (view: View) => {
        ready = true;
        opening.current = false;
        current.current = view;
        show({ view, onTop });
        old?.close();
      },
      onClose: (view: View) => {
        if (!ready) opening.current = false;
        if (current.current !== view) return;
        current.current = undefined;
        show(undefined);
      },
    };
    opening.current = true;
    const result = onTop
      ? await openWindowOnTop(options)
      : openChildWindow({
            ...options,
            position: old && { left: old.screenX, top: old.screenY },
          })
        ? "opened"
        : "blocked";
    if (result !== "opened") opening.current = false;
    return result;
  }
  return {
    view: shown?.view,
    onTop: !!shown?.onTop,
    open,
    close: () => shown?.view.close(),
  };
}
export type TerminalWindow = ReturnType<typeof useTerminalWindow>;
// Phones would open a tab instead, and pause the page that runs the program.
export const terminalWindowAvailable = () =>
  !matchMedia("(hover: none)").matches;
