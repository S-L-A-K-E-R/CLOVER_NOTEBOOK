import { redo, toggleComment, undo } from "@codemirror/commands";
import { gotoLine } from "@codemirror/search";
import {
  BookOpen,
  Camera,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCopy,
  ClipboardPaste,
  Cloud,
  Copy,
  CopyPlus,
  Download,
  EyeOff,
  FilePlus2,
  ExternalLink,
  FolderGit2,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Folders,
  Globe,
  ListChecks,
  LogOut,
  Maximize,
  Minimize,
  Pencil,
  Printer,
  SlidersHorizontal,
  SquareTerminal,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import { serialize, type Doc, type Settings, type Workspace } from "../model";
import type { Runner } from "../runtime/useRunner";
import { chooseTheme } from "../theme";
import { download } from "../ui/common";
import { MinimapControls } from "../ui/MinimapControls";
import { basename, dirname } from "../paths";
import type { Account } from "../sync/github";
import { isPrintable } from "../print/sections";
import { isMarkdown, isRunnable } from "../workspace";
import { ConnectedAs } from "./GitHubAccount";
import { website } from "./links";
import type { Action, Commands, Entry, Menus } from "./types";

// The menu bar. The command palette offers these actions and paletteActions.
// View holds only display options that have no button or Settings row.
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
      {
        label: "New folder",
        do: () => c.create("New folder"),
        icon: <FolderPlus />,
      },
      {
        label: "New workspace…",
        do: () => c.create("New workspace"),
        disabled: r.busy,
        icon: <Folders />,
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
      {
        ...printAction(c, file ? [file] : w.files),
        key: "Ctrl P",
      },
      ...(file && isMarkdown(file) ? [webPageAction(c, file)] : []),
      ...(file?.cells
        ? [
            {
              label: "Download without outputs",
              do: () => download(basename(file.name), serialize(file, false)),
            },
          ]
        : []),
      {
        label: "Export workspace ZIP",
        do: c.exportWorkspace,
        disabled: !w.files.length && !w.folders?.length,
      },
      {
        label: "Open GitHub repository…",
        icon: <FolderGit2 />,
        do: c.showRepositories,
      },
      {
        label: "Sync with GitHub…",
        icon: <Cloud />,
        do: () => c.showDialog({ type: "sync" }),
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
        keepOpen: true,
        do: () =>
          c.changeSettings({ density: compact ? "default" : "compact" }),
      },
      {
        label: "Hide icons",
        checked: textOnly,
        keepOpen: true,
        do: () => c.changeSettings({ density: textOnly ? "compact" : "text" }),
      },
      {
        label: "Minimap",
        checked: s.minimap,
        keepOpen: true,
        do: () => c.changeSettings({ minimap: !s.minimap }),
      },
      { label: "Zoom", zoomRow: true, do: () => {} },
      {
        label: focused ? "Exit focus view" : "Focus view",
        icon: focused ? <Minimize /> : <Maximize />,
        do: c.toggleFocus,
        disabled: !hasCode || r.busy,
      },
    ],
    Run: [
      {
        label: file?.cells ? "Run all cells" : "Run program",
        key: "F8",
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
      { label: "Stop", key: "Shift F8", do: c.stop, disabled: !r.busy },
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
      { label: "Notebook tutorial", do: c.openTutorial },
      { label: "Shortcuts", do: () => c.showDialog({ type: "keys" }) },
      {
        label: "Clover Notebook website",
        do: () => window.open(website, "_blank", "noopener"),
      },
      {
        label: "About Clover Notebook",
        do: () => c.showDialog({ type: "about" }),
      },
    ],
  };
}

// Commands that already have a button or a Settings row. The palette lists them
// so they stay searchable, and the menu bar leaves them out. The zoom steps
// replace the menu's zoom row, since the palette runs one command at a time.
export function paletteActions(c: Commands, s: Settings): Action[] {
  return [
    { label: "Zoom in", key: "Alt Shift =", do: () => c.zoom("in") },
    { label: "Zoom out", key: "Alt Shift −", do: () => c.zoom("out") },
    { label: "Reset zoom", key: "Alt Shift 0", do: () => c.zoom("reset") },
    { label: "Toggle sidebar", key: "Ctrl B", do: c.toggleSidebar },
    { label: "Toggle terminal", key: "Ctrl `", do: () => c.togglePanel() },
    ...(c.detachTerminal
      ? [{ label: "Open terminal in new window", do: c.detachTerminal }]
      : []),
    ...(c.pinTerminal
      ? [{ label: "Keep terminal window on top", do: c.pinTerminal }]
      : []),
    {
      label: "Search workspace",
      key: "Ctrl Shift F",
      do: c.searchWorkspace,
    },
    { label: "GitHub", do: c.showRepositories },
    { label: "Commit", do: () => c.showSide("Commit") },
    { label: "Variables", do: () => c.showSide("Variables") },
    { label: "TODO Explorer", do: () => c.showSide("TODO Explorer") },
    { label: "Libraries", do: () => c.showSide("Libraries") },
    { label: "History", do: () => c.showSide("History") },
    { label: "Extensions", do: () => c.showSide("Extensions") },
    {
      label: "Toggle theme",
      do: () => c.changeSettings(chooseTheme(s, s.otherTheme)),
    },
    {
      label: "Toggle word wrap",
      do: () => c.changeSettings({ wrap: !s.wrap }),
    },
  ];
}

// Right-click on the minimap. The same controls are in Settings > Editor.
export function minimapActions(c: Commands, s: Settings): Action[] {
  return [
    {
      label: "Minimap look",
      do: () => {},
      content: (
        <MinimapControls
          look={s.minimapLook}
          change={(minimapLook) => c.changeSettings({ minimapLook })}
        />
      ),
    },
    {
      label: "Hide minimap",
      icon: <EyeOff />,
      do: () => c.changeSettings({ minimap: false }),
    },
  ];
}

type ExplorerState = {
  canPaste: boolean;
  // Moving only makes sense once there is a folder.
  hasFolders: boolean;
  canCollapse: boolean;
  canExpand: boolean;
};

const newItems = (c: Commands, folder: string): Action[] => [
  {
    label: "New file",
    icon: <FilePlus2 />,
    do: () => c.create("New file", undefined, folder),
  },
  {
    label: "New folder",
    icon: <FolderPlus />,
    do: () => c.create("New folder", undefined, folder),
  },
];
const pasteInto = (
  c: Commands,
  canPaste: boolean,
  folder?: string,
): Action => ({
  label: "Paste",
  icon: <ClipboardPaste />,
  do: () => c.pasteFiles(folder),
  disabled: !canPaste,
});
// For the whole Explorer, also in the menu of one folder: a big project can
// leave no empty space to right-click.
const allFolderItems = (c: Commands, state: ExplorerState): Action[] =>
  state.hasFolders
    ? [
        {
          label: "Collapse all folders",
          icon: <ChevronsDownUp />,
          do: () => c.setAllFolders(false),
          disabled: !state.canCollapse,
        },
        {
          label: "Expand all folders",
          icon: <ChevronsUpDown />,
          do: () => c.setAllFolders(true),
          disabled: !state.canExpand,
        },
      ]
    : [];
const move = (c: Commands, entry: Entry): Action => ({
  label: "Move to…",
  icon: <FolderInput />,
  do: () => c.showDialog({ type: "move", entry }),
});
const copyPath = (c: Commands, path: string): Action => ({
  label: "Copy path",
  icon: <ClipboardCopy />,
  do: () => c.copyPath(path),
});

// Right-click on the workspace name or the empty space of the Explorer.
export function workspaceActions(
  c: Commands,
  w: Workspace,
  state: ExplorerState,
): Action[] {
  return [
    ...newItems(c, ""),
    pasteInto(c, state.canPaste, ""),
    { label: "Open files…", icon: <FolderOpen />, do: c.pickFiles },
    ...allFolderItems(c, state),
    {
      label: "Download workspace ZIP",
      icon: <Download />,
      do: c.exportWorkspace,
      disabled: !w.files.length && !w.folders?.length,
    },
    {
      label: "Rename workspace",
      icon: <Pencil />,
      do: () => c.create("Rename workspace"),
    },
  ];
}

export function folderActions(
  c: Commands,
  folder: string,
  state: ExplorerState,
): Action[] {
  return [
    ...newItems(c, folder),
    {
      label: "Rename",
      icon: <Pencil />,
      do: () => c.renameFolder(folder),
    },
    { label: "Copy", icon: <Copy />, do: () => c.copyFolder(folder) },
    pasteInto(c, state.canPaste, folder),
    {
      label: "Duplicate",
      icon: <CopyPlus />,
      do: () => c.duplicateFolder(folder),
    },
    move(c, { folder }),
    copyPath(c, folder),
    ...allFolderItems(c, state),
    {
      label: "Download ZIP",
      icon: <Download />,
      do: () => c.downloadFolder(folder),
    },
    {
      label: "Print or export…",
      icon: <Printer />,
      do: () => c.printFolder(folder),
    },
    {
      label: "Delete",
      icon: <Trash2 />,
      do: () => c.requestDeleteFolder(folder),
    },
  ];
}

// One Markdown file prints at once, looking like its preview. Everything else
// opens the print window.
const printAction = (c: Commands, files: Doc[]): Action => {
  const [file] = files;
  const markdown = files.length === 1 && isMarkdown(file);
  const { length } = files.filter(isPrintable);
  return {
    label: markdown
      ? "Print or save as PDF…"
      : length > 1
        ? `Print or export ${length} files…`
        : "Print or export…",
    icon: <Printer />,
    do: () => c.print(files),
    disabled: markdown ? !file.source.trim() : !length,
  };
};
const webPageAction = (c: Commands, file: Doc): Action => ({
  label: "Download as web page",
  icon: <Globe />,
  do: () => c.downloadWebPage(file),
  disabled: !file.source.trim(),
});

// The button above a Markdown file.
export const exportActions = (c: Commands, file: Doc): Action[] => [
  printAction(c, [file]),
  {
    label: "Download Markdown",
    icon: <Download />,
    do: () => c.downloadFiles([file]),
  },
  webPageAction(c, file),
];

// The menu of the GitHub account.
export const accountActions = (
  c: Commands,
  account: Account,
  // The panel already lists the repositories.
  from: "bar" | "panel",
  // Absent when a key connects Clover instead of a sign-in.
  signIn?: { chooseRepositories: () => void; signOut: () => void },
): Action[] => [
  {
    label: "Account",
    do: () => {},
    content: <ConnectedAs account={account} />,
  },
  ...(from === "bar"
    ? [
        {
          label: "Your repositories",
          icon: <FolderGit2 />,
          do: c.showRepositories,
        },
      ]
    : []),
  {
    label: "View profile on GitHub",
    icon: <ExternalLink />,
    do: () =>
      window.open("https://github.com/" + account.login, "_blank", "noopener"),
  },
  ...(signIn
    ? [
        {
          label: "Choose repositories",
          icon: <ListChecks />,
          do: signIn.chooseRepositories,
        },
        { label: "Sign out", icon: <LogOut />, do: signIn.signOut },
      ]
    : []),
];

// The menu of a repository that is in Clover.
export function repositoryActions(
  c: Commands,
  w: Workspace,
  {
    current,
    blocked,
    show,
    openCopy,
  }: {
    current: boolean;
    // Another workspace can't open now.
    blocked: boolean;
    show: () => void;
    openCopy: () => void;
  },
): Action[] {
  return [
    {
      label: "Open",
      icon: <FolderOpen />,
      do: show,
      disabled: blocked && !current,
    },
    {
      label: "Open a new copy",
      icon: <CopyPlus />,
      do: openCopy,
      disabled: blocked,
    },
    {
      label: "View on GitHub",
      icon: <ExternalLink />,
      do: () =>
        window.open(
          `https://github.com/${w.repository!.path}`,
          "_blank",
          "noopener",
        ),
    },
    {
      label: "Remove from Clover…",
      icon: <Trash2 />,
      do: () => c.showDialog({ type: "remove-repository", workspace: w }),
      disabled: blocked && current,
    },
  ];
}

// The context menu of tabs and, with `explorer`, of Explorer file rows.
export function fileActions(
  c: Commands,
  files: Doc[],
  explorer?: ExplorerState,
): Action[] {
  const [f] = files;
  const many = files.length > 1;
  // Files with a tab are open already, so their menu closes them instead. That
  // comes first to be far from Delete, which removes the files.
  const items: Action[] = [
    explorer
      ? {
          label: many ? "Open selected" : "Open",
          icon: <FolderOpen />,
          do: () => c.open({ doc: f }, files),
        }
      : {
          label: many ? "Close selected tabs" : "Close tab",
          icon: <X />,
          do: () => c.closeTabs(files),
        },
  ];
  if (explorer && !many) items.push(...newItems(c, dirname(f.name)));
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
      pasteInto(c, explorer.canPaste, many ? undefined : dirname(f.name)),
    );
  items.push({
    label: "Duplicate",
    icon: <CopyPlus />,
    do: () => c.duplicate(files),
  });
  if (explorer?.hasFolders) items.push(move(c, { files }));
  if (explorer && !many) items.push(copyPath(c, f.name));
  return [
    ...items,
    {
      label: many ? "Download ZIP" : "Download",
      icon: <Download />,
      do: () => c.downloadFiles(files),
    },
    ...(files.some(isPrintable) ? [printAction(c, files)] : []),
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
