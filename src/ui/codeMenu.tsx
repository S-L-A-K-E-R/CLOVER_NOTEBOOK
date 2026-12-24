import type { Notify } from "../notice";
import { t } from "../i18n/translate";
import { toggleComment } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import {
  ArrowRightToLine,
  ClipboardPaste,
  Copy,
  ListTree,
  MessageSquareCode,
  Pencil,
  Scissors,
  Search,
  WandSparkles,
} from "lucide-react";

type Commands = {
  rename: () => void;
  definition: () => void;
  references: () => void;
  find: () => void;
  format: () => void;
  notify: Notify;
  busy: boolean;
  // The caret is on a name rather than a keyword, number, string or comment.
  symbol: boolean;
};

export function codeActions(
  view: EditorView,
  offset: number,
  commands: Commands,
) {
  const { state } = view;
  const selection = state.selection.main;
  const word = state.wordAt(offset);
  const range = selection.empty ? word : selection;
  const multiple = state.selection.ranges.length > 1;

  async function clipboard(action: "cut" | "copy" | "paste") {
    try {
      let insert = "";
      if (action === "paste") insert = await navigator.clipboard.readText();
      else if (range) {
        await navigator.clipboard.writeText(
          state.sliceDoc(range.from, range.to),
        );
        if (action === "copy") return;
      }
      if (
        !view.dom.isConnected ||
        view.state.doc !== state.doc ||
        !view.state.selection.eq(state.selection)
      )
        return commands.notify(t("Selection changed. Try again."), "hint");
      if (action === "paste" && !insert) return;
      view.dispatch({
        ...state.replaceSelection(insert),
        userEvent: action === "paste" ? "input.paste" : "delete.cut",
        scrollIntoView: true,
      });
    } catch {
      commands.notify(
        t("Clipboard unavailable. Use the keyboard shortcut instead."),
        "error",
      );
    }
  }

  return [
    {
      label: t("Rename symbol"),
      key: "F2",
      icon: <Pencil />,
      do: commands.rename,
      disabled: !commands.symbol || commands.busy,
    },
    {
      label: t("Go to definition"),
      key: "F12",
      icon: <ArrowRightToLine />,
      do: commands.definition,
      disabled: !commands.symbol,
    },
    {
      label: t("Find references"),
      key: "Shift F12",
      icon: <ListTree />,
      do: commands.references,
      disabled: !commands.symbol,
    },
    {
      label: t("Cut"),
      key: "Ctrl X",
      icon: <Scissors />,
      do: () => clipboard("cut"),
      disabled: multiple || selection.empty,
      divider: true,
    },
    {
      label: t("Copy"),
      key: "Ctrl C",
      icon: <Copy />,
      do: () => clipboard("copy"),
      disabled: multiple || !range,
    },
    {
      label: t("Paste"),
      key: "Ctrl V",
      icon: <ClipboardPaste />,
      do: () => clipboard("paste"),
      disabled: multiple,
    },
    {
      label: t("Find and replace"),
      key: "Ctrl F",
      icon: <Search />,
      do: commands.find,
      divider: true,
    },
    {
      label: t("Toggle comment"),
      key: "Ctrl /",
      icon: <MessageSquareCode />,
      do: () => toggleComment(view),
    },
    {
      label: t("Format code"),
      key: "Alt Shift F",
      icon: <WandSparkles />,
      do: commands.format,
    },
  ];
}
