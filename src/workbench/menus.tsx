import { redo, toggleComment, undo } from "@codemirror/commands";
import { gotoLine } from "@codemirror/search";
import {
  Bug,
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
  FolderCog,
  FolderGit2,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Folders,
  Globe,
  Link,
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
import { plural, t } from "../i18n/translate";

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
        label: t("New file"),
        do: () => c.create(),
        key: "Ctrl Alt N",
        icon: <FilePlus2 />,
      },
      {
        label: t("New notebook"),
        do: () => c.create("New notebook"),
        icon: <BookOpen />,
      },
      {
        label: t("New folder"),
        do: () => c.create("New folder"),
        icon: <FolderPlus />,
      },
      {
        label: t("New workspace…"),
        do: () => c.create("New workspace"),
        disabled: r.busy,
        icon: <Folders />,
      },
      ...(hasOthers
        ? [
            {
              label: t("Switch workspace"),
              do: () => c.showDialog({ type: "workspaces" }),
              disabled: r.busy,
            },
          ]
        : []),
      {
        label: t("Open files…"),
        do: c.pickFiles,
        key: "Ctrl O",
        icon: <FolderOpen />,
      },
      {
        label: t("Download file"),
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
              label: t("Download without outputs"),
              do: () => download(basename(file.name), serialize(file, false)),
            },
          ]
        : []),
      {
        label: t("Export workspace ZIP"),
        do: c.exportWorkspace,
        disabled: !w.files.length && !w.folders?.length,
      },
      {
        label: t("Saved work and storage…"),
        do: () => c.showDialog({ type: "storage" }),
      },
      {
        label: t("Open GitHub repository…"),
        icon: <FolderGit2 />,
        do: c.showRepositories,
      },
      {
        label: t("Sync with GitHub…"),
        icon: <Cloud />,
        do: () => c.showDialog({ type: "sync" }),
      },
      {
        label: t("Save snapshot"),
        do: () => file && c.snapshot([file]),
        disabled: !file,
      },
      {
        label: t("Rename file"),
        do: () => c.create("Rename file", file),
        disabled: !file,
      },
      {
        label: t("Close tab"),
        do: () => file && c.closeTabs([file]),
        disabled: !file,
      },
    ],
    Edit: [
      { label: t("Undo"), do: c.editAction(undo), key: "Ctrl Z" },
      { label: t("Redo"), do: c.editAction(redo), key: "Ctrl Y" },
      {
        label: t("Find and replace"),
        do: c.editAction(c.searchEditor),
        key: "Ctrl F",
      },
      {
        label: t("Rename symbol"),
        do: c.renameSymbol,
        key: "F2",
        disabled: !file || r.busy,
      },
      {
        label: t("Go to definition"),
        key: "F12",
        do: () => c.goToDefinition(),
        disabled: !file,
      },
      {
        label: t("Find references"),
        key: "Shift F12",
        do: () => c.findReferences(),
        disabled: !file,
      },
      { label: t("Go to line"), do: c.editAction(gotoLine), key: "Ctrl G" },
      {
        label: t("Toggle comment"),
        do: c.editAction(toggleComment),
        key: "Ctrl /",
      },
      {
        label: t("Format code"),
        do: c.format,
        key: "Alt Shift F",
        disabled: !file,
      },
      { label: t("Settings"), do: () => c.showSettings(), key: "Ctrl ," },
    ],
    View: [
      {
        label: t("Compact view"),
        checked: compact,
        keepOpen: true,
        do: () =>
          c.changeSettings({ density: compact ? "default" : "compact" }),
      },
      {
        label: t("Hide icons"),
        checked: textOnly,
        keepOpen: true,
        do: () => c.changeSettings({ density: textOnly ? "compact" : "text" }),
      },
      {
        label: t("Minimap"),
        checked: s.minimap,
        keepOpen: true,
        do: () => c.changeSettings({ minimap: !s.minimap }),
      },
      { label: t("Zoom"), zoomRow: true, do: () => {} },
      {
        label: focused ? t("Exit focus view") : t("Focus view"),
        icon: focused ? <Minimize /> : <Maximize />,
        do: c.toggleFocus,
        disabled: !hasCode || r.busy,
      },
    ],
    Run: [
      {
        label: file?.cells ? t("Run all cells") : t("Run program"),
        key: "F8",
        do: c.run,
        disabled: r.busy || !canRun,
      },
      ...(file?.cells
        ? [
            {
              label: ordered
                ? t("Run through current cell")
                : t("Run current cell"),
              key: "Ctrl Enter",
              do: c.runCurrent,
              disabled: r.busy,
            },
            {
              label: t("Notebook execution mode…"),
              do: () => c.showDialog({ type: "execution" }),
              disabled: r.busy,
            },
            ...(ordered
              ? []
              : [
                  {
                    label: t("Restart session"),
                    do: () => r.restart(file),
                    disabled: r.busy || !r.history,
                  },
                ]),
          ]
        : []),
      ...(file?.cells
        ? []
        : [
            {
              label: t("Debug program"),
              icon: <Bug />,
              key: "Ctrl F8",
              do: c.debug,
              disabled: r.busy || !canRun,
            },
            {
              label: t("Add or remove a breakpoint"),
              key: "F9",
              do: c.toggleBreakpoint,
              disabled: !hasCode,
            },
          ]),
      {
        label: t("Run with checks"),
        checked: s.runChecks,
        keepOpen: true,
        do: () => c.changeSettings({ runChecks: !s.runChecks }),
      },
      {
        label: file?.cells
          ? t("Visualize all cells")
          : t("Visualize execution"),
        icon: <Workflow />,
        do: () => file && r.run(file, undefined, "visualize"),
        disabled: r.busy || !canRun,
      },
      {
        label: t("Run with coverage"),
        do: () => file && r.run(file, undefined, "coverage"),
        disabled: r.busy || !canRun,
      },
      {
        label: t("Profile execution"),
        do: () => file && r.run(file, undefined, "profile"),
        disabled: r.busy || !canRun,
      },
      {
        label: t("Build only"),
        do: () => file && r.run(file, undefined, "check"),
        disabled: r.busy || !canRun,
      },
      {
        label: t("Export WebAssembly"),
        do: () => file && r.run(file, undefined, "wasm"),
        disabled: r.busy || !canRun,
      },
      { label: t("Stop"), key: "Shift F8", do: c.stop, disabled: !r.busy },
      {
        label: t("Compiler settings"),
        do: () => c.showSettings(1),
        icon: <SlidersHorizontal />,
      },
      {
        label: t("Project settings…"),
        do: () => c.showDialog({ type: "project" }),
        icon: <FolderCog />,
      },
      {
        label: t("Terminal settings"),
        do: () => c.showSettings(2),
        icon: <SquareTerminal />,
      },
    ],
    Help: [
      { label: t("Guided tour"), do: c.startTour },
      {
        label: t("Source file tutorial"),
        do: () => c.openTutorial("program"),
      },
      {
        label: t("Notebook tutorial"),
        do: () => c.openTutorial("notebook"),
      },
      { label: t("Shortcuts"), do: () => c.showDialog({ type: "keys" }) },
      {
        label: t("Clover Notebook website"),
        do: () => window.open(website, "_blank", "noopener"),
      },
      {
        label: t("About Clover Notebook"),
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
    { label: t("Zoom in"), key: "Alt Shift =", do: () => c.zoom("in") },
    { label: t("Zoom out"), key: "Alt Shift −", do: () => c.zoom("out") },
    { label: t("Reset zoom"), key: "Alt Shift 0", do: () => c.zoom("reset") },
    { label: t("Toggle sidebar"), key: "Ctrl B", do: c.toggleSidebar },
    { label: t("Toggle terminal"), key: "Ctrl `", do: () => c.togglePanel() },
    ...(c.detachTerminal
      ? [{ label: t("Open terminal in new window"), do: c.detachTerminal }]
      : []),
    ...(c.pinTerminal
      ? [{ label: t("Keep terminal window on top"), do: c.pinTerminal }]
      : []),
    {
      label: t("Search workspace"),
      key: "Ctrl Shift F",
      do: c.searchWorkspace,
    },
    { label: "GitHub", do: c.showRepositories },
    { label: t("Commit"), do: () => c.showSide("Commit") },
    { label: t("Variables"), do: () => c.showSide("Variables") },
    { label: t("Debugger"), do: () => c.showSide("Debugger") },
    { label: t("TODO Explorer"), do: () => c.showSide("TODO Explorer") },
    { label: t("Libraries"), do: () => c.showSide("Libraries") },
    { label: t("History"), do: () => c.showSide("History") },
    {
      label: t("Toggle theme"),
      do: () => c.changeSettings(chooseTheme(s, s.otherTheme)),
    },
    {
      label: t("Toggle word wrap"),
      do: () => c.changeSettings({ wrap: !s.wrap }),
    },
  ];
}

// Right-click on the minimap. The same controls are in Settings > Editor.
export function minimapActions(c: Commands, s: Settings): Action[] {
  return [
    {
      label: t("Minimap look"),
      do: () => {},
      content: (
        <MinimapControls
          look={s.minimapLook}
          change={(minimapLook) => c.changeSettings({ minimapLook })}
        />
      ),
    },
    {
      label: t("Hide minimap"),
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
    label: t("New file"),
    icon: <FilePlus2 />,
    do: () => c.create("New file", undefined, folder),
  },
  {
    label: t("New folder"),
    icon: <FolderPlus />,
    do: () => c.create("New folder", undefined, folder),
  },
];
const pasteInto = (
  c: Commands,
  canPaste: boolean,
  folder?: string,
): Action => ({
  label: t("Paste"),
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
          label: t("Collapse all folders"),
          icon: <ChevronsDownUp />,
          do: () => c.setAllFolders(false),
          disabled: !state.canCollapse,
        },
        {
          label: t("Expand all folders"),
          icon: <ChevronsUpDown />,
          do: () => c.setAllFolders(true),
          disabled: !state.canExpand,
        },
      ]
    : [];
const move = (c: Commands, entry: Entry): Action => ({
  label: t("Move to…"),
  icon: <FolderInput />,
  do: () => c.showDialog({ type: "move", entry }),
});
const copyPath = (c: Commands, path: string): Action => ({
  label: t("Copy path"),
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
    { label: t("Open files…"), icon: <FolderOpen />, do: c.pickFiles },
    ...allFolderItems(c, state),
    {
      label: t("Download workspace ZIP"),
      icon: <Download />,
      do: c.exportWorkspace,
      disabled: !w.files.length && !w.folders?.length,
    },
    {
      label: t("Rename workspace"),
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
      label: t("Rename"),
      icon: <Pencil />,
      do: () => c.renameFolder(folder),
    },
    { label: t("Copy"), icon: <Copy />, do: () => c.copyFolder(folder) },
    pasteInto(c, state.canPaste, folder),
    {
      label: t("Duplicate"),
      icon: <CopyPlus />,
      do: () => c.duplicateFolder(folder),
    },
    move(c, { folder }),
    copyPath(c, folder),
    ...allFolderItems(c, state),
    {
      label: t("Download ZIP"),
      icon: <Download />,
      do: () => c.downloadFolder(folder),
    },
    {
      label: t("Print or export…"),
      icon: <Printer />,
      do: () => c.printFolder(folder),
    },
    {
      label: t("Delete"),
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
      ? t("Print or save as PDF…")
      : length > 1
        ? plural(
            length,
            "Print or export {count} file…",
            "Print or export {count} files…",
          )
        : t("Print or export…"),
    icon: <Printer />,
    do: () => c.print(files),
    disabled: markdown ? !file.source.trim() : !length,
  };
};
const webPageAction = (c: Commands, file: Doc): Action => ({
  label: t("Download as web page"),
  icon: <Globe />,
  do: () => c.downloadWebPage(file),
  disabled: !file.source.trim(),
});

// The button above a Markdown file.
export const exportActions = (c: Commands, file: Doc): Action[] => [
  printAction(c, [file]),
  {
    label: t("Download Markdown"),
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
    label: t("Account"),
    do: () => {},
    content: <ConnectedAs account={account} />,
  },
  ...(from === "bar"
    ? [
        {
          label: t("Your repositories"),
          icon: <FolderGit2 />,
          do: c.showRepositories,
        },
      ]
    : []),
  {
    label: t("View profile on GitHub"),
    icon: <ExternalLink />,
    do: () =>
      window.open("https://github.com/" + account.login, "_blank", "noopener"),
  },
  ...(signIn
    ? [
        {
          label: t("Choose repositories"),
          icon: <ListChecks />,
          do: signIn.chooseRepositories,
        },
        { label: t("Sign out"), icon: <LogOut />, do: signIn.signOut },
      ]
    : []),
];

const copyLink = (copy?: () => void): Action[] =>
  copy ? [{ label: t("Copy link"), icon: <Link />, do: copy }] : [];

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
      label: t("Open"),
      icon: <FolderOpen />,
      do: show,
      disabled: blocked && !current,
    },
    {
      label: t("Open a new copy"),
      icon: <CopyPlus />,
      do: openCopy,
      disabled: blocked,
    },
    {
      label: t("View on GitHub"),
      icon: <ExternalLink />,
      do: () =>
        window.open(
          `https://github.com/${w.repository!.path}`,
          "_blank",
          "noopener",
        ),
    },
    ...copyLink(c.copyLink(w)),
    {
      label: t("Remove from Clover…"),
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
          label: many ? t("Open selected") : t("Open"),
          icon: <FolderOpen />,
          do: () => c.open({ doc: f }, files),
        }
      : {
          label: many ? t("Close selected tabs") : t("Close tab"),
          icon: <X />,
          do: () => c.closeTabs(files),
        },
  ];
  if (explorer && !many) items.push(...newItems(c, dirname(f.name)));
  if (!many)
    items.push({
      label: t("Rename"),
      icon: <Pencil />,
      do: () => c.create("Rename file", f),
    });
  if (explorer)
    items.push(
      {
        label: many ? t("Copy selected") : t("Copy"),
        icon: <Copy />,
        do: () => c.copyFiles(files),
      },
      pasteInto(c, explorer.canPaste, many ? undefined : dirname(f.name)),
    );
  items.push({
    label: t("Duplicate"),
    icon: <CopyPlus />,
    do: () => c.duplicate(files),
  });
  if (explorer?.hasFolders) items.push(move(c, { files }));
  if (explorer && !many) items.push(copyPath(c, f.name));
  if (!many) items.push(...copyLink(c.copyLink(undefined, f)));
  return [
    ...items,
    {
      label: many ? t("Download ZIP") : t("Download"),
      icon: <Download />,
      do: () => c.downloadFiles(files),
    },
    ...(files.some(isPrintable) ? [printAction(c, files)] : []),
    {
      label: many ? t("Save snapshots") : t("Save snapshot"),
      icon: <Camera />,
      do: () => c.snapshot(files),
    },
    {
      label: many ? t("Delete selected") : t("Delete"),
      icon: <Trash2 />,
      do: () => c.requestDelete(files),
    },
  ];
}
