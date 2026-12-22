import { redo, toggleComment, undo } from "@codemirror/commands";
import { gotoLine } from "@codemirror/search";
import {
  BookOpen,
  Camera,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Download,
  FilePlus2,
  FolderOpen,
  Maximize,
  Minimize,
  Pencil,
  SlidersHorizontal,
  SquareTerminal,
  Trash2,
  Workflow,
} from "lucide-react";
import { serialize, type Doc, type Settings, type Workspace } from "../model";
import type { Runner } from "../runtime/useRunner";
import { download } from "../ui/common";
import { isRunnable } from "../workspace";
import type { Action, Commands, Menus } from "./types";

// The menu bar. The command palette offers the same actions.
export function applicationMenus(
  c: Commands,
  {
    workspace: w,
    file,
    settings: s,
    runner: r,
    hasOthers,
    hasCode,
    focused,
  }: {
    workspace: Workspace;
    file?: Doc;
    settings: Settings;
    runner: Runner;
    hasOthers: boolean;
    hasCode: boolean;
    focused: boolean;
  },
): Menus {
  const canRun = isRunnable(file);
  const ordered = file?.executionMode === "top-to-bottom";
  const compact = s.density !== "default";
  const textOnly = s.density === "text";
  return {
    File: [
      {
        label: "New file",
        do: () => c.create(),
        key: "Ctrl Alt N",
        icon: <FilePlus2 />,
      },
      {
        label: "New notebook",
        do: () => c.create("New notebook"),
        icon: <BookOpen />,
      },
      ...(hasOthers
        ? [
            {
              label: "Switch workspace",
              do: () => c.showDialog({ type: "workspaces" }),
              disabled: r.busy,
            },
          ]
        : []),
      {
        label: "Open files…",
        do: c.pickFiles,
        key: "Ctrl O",
        icon: <FolderOpen />,
      },
      {
        label: "Download file",
        do: () => c.exportFile(),
        key: "Ctrl Shift S",
        disabled: !file,
        icon: <Download />,
      },
      ...(file?.cells
        ? [
            {
              label: "Download without outputs",
              do: () => download(file.name, serialize(file, false)),
            },
          ]
        : []),
      {
        label: "Export workspace ZIP",
        do: () => c.exportZip(w.files, w.name),
        disabled: !w.files.length,
      },
      {
        label: "Save snapshot",
        do: () => file && c.snapshot([file]),
        disabled: !file,
      },
      {
        label: "Rename file",
        do: () => c.create("Rename file", file),
        disabled: !file,
      },
      {
        label: "Close tab",
        do: () => file && c.closeTabs([file]),
        disabled: !file,
      },
    ],
    Edit: [
      { label: "Undo", do: c.editAction(undo), key: "Ctrl Z" },
      { label: "Redo", do: c.editAction(redo), key: "Ctrl Y" },
      {
        label: "Find and replace",
        do: c.editAction(c.searchEditor),
        key: "Ctrl F",
      },
      {
        label: "Rename symbol",
        do: c.renameSymbol,
        key: "F2",
        disabled: !file || r.busy,
      },
      {
        label: "Go to definition",
        key: "F12",
        do: () => c.goToDefinition(),
        disabled: !file,
      },
      {
        label: "Find references",
        key: "Shift F12",
        do: () => c.findReferences(),
        disabled: !file,
      },
      { label: "Go to line", do: c.editAction(gotoLine), key: "Ctrl G" },
      {
        label: "Toggle comment",
        do: c.editAction(toggleComment),
        key: "Ctrl /",
      },
      { label: "Format C", do: c.format, key: "Alt Shift F", disabled: !file },
      { label: "Settings", do: () => c.showSettings(), key: "Ctrl ," },
    ],
    View: [
      {
        label: "Compact view",
        checked: compact,
        do: () =>
          c.changeSettings({ density: compact ? "default" : "compact" }),
      },
      {
        label: "Hide icons",
        checked: textOnly,
        do: () => c.changeSettings({ density: textOnly ? "compact" : "text" }),
      },
      { label: "Zoom", zoomRow: true, do: () => {} },
      {
        label: focused ? "Exit focus view" : "Focus view",
        icon: focused ? <Minimize /> : <Maximize />,
        do: c.toggleFocus,
        disabled: !hasCode || r.busy,
      },
      {
        label: "Command palette",
        key: "Ctrl K",
        do: () => c.showDialog({ type: "palette" }),
      },
      {
        label: "Toggle sidebar",
        key: "Ctrl B",
        do: c.toggleSidebar,
      },
      { label: "Toggle terminal", key: "Ctrl `", do: c.togglePanel },
      {
        label: "Search workspace",
        key: "Ctrl Shift F",
        do: c.searchWorkspace,
      },
      { label: "Variables", do: () => c.showSide("Variables") },
      { label: "TODO Explorer", do: () => c.showSide("TODO Explorer") },
      { label: "Libraries", do: () => c.showSide("Libraries") },
      { label: "History", do: () => c.showSide("History") },
      { label: "Extensions", do: () => c.showSide("Extensions") },
      {
        label: "Toggle theme",
        do: () =>
          c.changeSettings({ theme: s.theme === "dark" ? "light" : "dark" }),
      },
      {
        label: "Toggle word wrap",
        do: () => c.changeSettings({ wrap: !s.wrap }),
      },
    ],
    Run: [
      {
        label: file?.cells ? "Run all cells" : "Run program",
        key: "F5",
        do: c.run,
        disabled: r.busy || !canRun,
      },
      ...(file?.cells
        ? [
            {
              label: ordered ? "Run through current cell" : "Run current cell",
              key: "Ctrl Enter",
              do: c.runCurrent,
              disabled: r.busy,
            },
            {
              label: "Notebook execution mode…",
              do: () => c.showDialog({ type: "execution" }),
              disabled: r.busy,
            },
            ...(ordered
              ? []
              : [
                  {
                    label: "Restart session",
                    do: () => r.restart(file),
                    disabled: r.busy || !r.history,
                  },
                ]),
          ]
        : []),
      {
        label: file?.cells ? "Visualize all cells" : "Visualize execution",
        icon: <Workflow />,
        do: () => file && r.run(file, undefined, "visualize"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Run with coverage",
        do: () => file && r.run(file, undefined, "coverage"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Profile execution",
        do: () => file && r.run(file, undefined, "profile"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Build only",
        do: () => file && r.run(file, undefined, "check"),
        disabled: r.busy || !canRun,
      },
      {
        label: "Export WebAssembly",
        do: () => file && r.run(file, undefined, "wasm"),
        disabled: r.busy || !canRun,
      },
      { label: "Stop", key: "Shift F5", do: c.stop, disabled: !r.busy },
      {
        label: "Compiler settings",
        do: () => c.showSettings(1),
        icon: <SlidersHorizontal />,
      },
      {
        label: "Terminal settings",
        do: () => c.showSettings(2),
        icon: <SquareTerminal />,
      },
    ],
    Help: [
      { label: "Keyboard shortcuts", do: () => c.showDialog({ type: "keys" }) },
      { label: "About CLOVER", do: () => c.showDialog({ type: "about" }) },
    ],
  };
}

// The palette runs one command at a time, so it lists the zoom steps separately.
export function paletteActions(c: Commands, menus: Menus): Action[] {
  return Object.values(menus)
    .flat()
    .flatMap((action) =>
      action.zoomRow
        ? [
            {
              label: "Zoom in",
              key: "Alt Shift =",
              do: () => c.zoom("in"),
            },
            {
              label: "Zoom out",
              key: "Alt Shift −",
              do: () => c.zoom("out"),
            },
            {
              label: "Reset zoom",
              key: "Alt Shift 0",
              do: () => c.zoom("reset"),
            },
          ]
        : [action],
    );
}

// The context menu of tabs and Explorer rows.
export function fileActions(
  c: Commands,
  files: Doc[],
  { explorer, canPaste }: { explorer: boolean; canPaste: boolean },
): Action[] {
  const [f] = files;
  const many = files.length > 1;
  const paste: Action = {
    label: "Paste",
    icon: <ClipboardPaste />,
    do: c.pasteFiles,
    disabled: !canPaste,
  };
  if (!f) return [paste];
  const items: Action[] = [
    {
      label: many ? "Open selected" : "Open",
      icon: <FolderOpen />,
      do: () => c.open({ doc: f }, files),
    },
  ];
  if (!many)
    items.push({
      label: "Rename",
      icon: <Pencil />,
      do: () => c.create("Rename file", f),
    });
  if (explorer)
    items.push(
      {
        label: many ? "Copy selected" : "Copy",
        icon: <Copy />,
        do: () => c.copyFiles(files),
      },
      paste,
    );
  return [
    ...items,
    { label: "Duplicate", icon: <CopyPlus />, do: () => c.duplicate(files) },
    {
      label: many ? "Download ZIP" : "Download",
      icon: <Download />,
      do: () => c.downloadFiles(files),
    },
    {
      label: many ? "Save snapshots" : "Save snapshot",
      icon: <Camera />,
      do: () => c.snapshot(files),
    },
    {
      label: many ? "Delete selected" : "Delete",
      icon: <Trash2 />,
      do: () => c.requestDelete(files),
    },
  ];
}
