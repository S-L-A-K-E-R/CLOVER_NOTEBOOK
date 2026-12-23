import type { Notify } from "../notice";
import { toggleComment } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import {
  ArrowRightToLine,
  Blocks,
  ClipboardPaste,
  Copy,
  ListTree,
  MessageSquareCode,
  Pencil,
  Scissors,
  Search,
  WandSparkles,
  Waypoints,
} from "lucide-react";

type Commands = {
  rename: () => void;
  definition: () => void;
  references: () => void;
  codeMap: () => void;
  editVisually: () => void;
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
        return commands.notify("Selection changed. Try again.", "hint");
      if (action === "paste" && !insert) return;
      view.dispatch({
        ...state.replaceSelection(insert),
        userEvent: action === "paste" ? "input.paste" : "delete.cut",
        scrollIntoView: true,
      });
    } catch {
      commands.notify(
        "Clipboard unavailable. Use the keyboard shortcut instead.",
        "error",
      );
    }
  }

  return [
    {
      label: "Rename symbol",
      key: "F2",
      icon: <Pencil />,
      do: commands.rename,
      disabled: !commands.symbol || commands.busy,
    },
    {
      label: "Go to definition",
      key: "F12",
      icon: <ArrowRightToLine />,
      do: commands.definition,
      disabled: !commands.symbol,
    },
    {
      label: "Find references",
      key: "Shift F12",
      icon: <ListTree />,
      do: commands.references,
      disabled: !commands.symbol,
    },
    {
      label: "Code map",
      icon: <Waypoints />,
      do: commands.codeMap,
    },
    { label: "Visual editor", icon: <Blocks />, do: commands.editVisually },
    {
      label: "Cut",
      key: "Ctrl X",
      icon: <Scissors />,
      do: () => clipboard("cut"),
      disabled: multiple || selection.empty,
      divider: true,
    },
    {
      label: "Copy",
      key: "Ctrl C",
      icon: <Copy />,
      do: () => clipboard("copy"),
      disabled: multiple || !range,
    },
    {
      label: "Paste",
      key: "Ctrl V",
      icon: <ClipboardPaste />,
      do: () => clipboard("paste"),
      disabled: multiple,
    },
    {
      label: "Find and replace",
      key: "Ctrl F",
      icon: <Search />,
      do: commands.find,
      divider: true,
    },
    {
      label: "Toggle comment",
      key: "Ctrl /",
      icon: <MessageSquareCode />,
      do: () => toggleComment(view),
    },
    {
      label: "Format C",
      key: "Alt Shift F",
      icon: <WandSparkles />,
      do: commands.format,
    },
  ];
}
